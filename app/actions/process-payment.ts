"use server"

import { connectToDatabase } from "@/lib/mongodb"
import Order from "@/model/order"
import Table from "@/model/table"
import Shift from "@/model/shift"
import Promotion from "@/model/promotion"
import Tax from "@/model/tax"
import { cookies } from "next/headers"

// ─── Helper ─────────────────────────────────────────────────────────────────
async function getStaffSession() {
  const cookieStore = await cookies()
  const token = cookieStore.get("staff_session_token")?.value
  if (!token) return null
  const [staffId, branchId, accountId] = token.split("|")
  if (!staffId || !branchId || !accountId) return null
  return { staffId, branchId, accountId }
}

async function recordPaymentToShift(
  accountId: string,
  branchId: string,
  staffId: string,
  cashTendered: number,
  cashChange: number,
  method: string,
  orderId: string
) {
  const shift = await Shift.findOne({ accountId, branchId, staffId, status: "open" })
  if (!shift) return

  if (method === "cash") {
    shift.cashDrawerTransactions.push({
      type: "in",
      amount: cashTendered,
      reason: `Pembayaran tunai Order #${orderId.slice(-6).toUpperCase()}`,
    })
    shift.expectedCash += cashTendered

    if (cashChange > 0) {
      shift.cashDrawerTransactions.push({
        type: "out",
        amount: cashChange,
        reason: `Kembalian Order #${orderId.slice(-6).toUpperCase()}`,
      })
      shift.expectedCash -= cashChange
    }
  }

  await shift.save()
}

function checkOrderCompletion(order: any): boolean {
  // Order is complete when both seat payments and item paid quantities are settled.
  // We check items as the primary source of truth.
  return order.items.every((i: any) => (i.paidQuantity || 0) >= i.quantity)
}

// ─── SPLIT BILL PER SEAT (Cash) ─────────────────────────────────────────────
export async function processCashPaymentAction(
  orderId: string,
  /**
   * seatNos: number[] | "all"  → Split bill per seat (original behavior)
   * itemsToPay: { menuId, seat, quantity }[] | "all_items" → Split bill per item (new)
   */
  target: number[] | "all" | { menuId: string; seat: number; quantity: number }[],
  cashTendered: number,
) {
  try {
    const session = await getStaffSession()
    if (!session) return { success: false, message: "Sesi tidak valid." }

    await connectToDatabase()
    const { staffId, branchId, accountId } = session

    const order = await Order.findOne({ _id: orderId, accountId, branchId })
    if (!order) return { success: false, message: "Pesanan tidak ditemukan." }

    if (cashTendered <= 0) return { success: false, message: "Jumlah pembayaran tidak valid." }

    const previouslyPaid = order.payments.reduce((acc: number, p: any) => acc + p.amount, 0)
    let totalDue = 0
    let paymentRecord: any = { method: "cash", cashTendered, cashChange: 0 }
    
    // ── Mode A: seat-based ──────────────────────────────────────────────
    if (target === "all" || (Array.isArray(target) && typeof target[0] === "number")) {
      const seatNos = target === "all"
        ? order.seatPayments.filter((sp: any) => sp.status === "unpaid").map((sp: any) => sp.seatNo)
        : (target as number[])

      totalDue = order.seatPayments
        .filter((sp: any) => seatNos.includes(sp.seatNo))
        .reduce((acc: number, sp: any) => acc + (sp.subtotal - (sp.paidAmount || 0)), 0)

      if (totalDue <= 0) return { success: false, message: "Tagihan untuk kursi ini sudah lunas." }

      const amountApplied = Math.min(cashTendered, totalDue)
      const cashChange = cashTendered > totalDue ? cashTendered - totalDue : 0

      let remaining = amountApplied
      order.seatPayments.forEach((sp: any) => {
        if (seatNos.includes(sp.seatNo) && sp.status === "unpaid" && remaining > 0) {
          const seatRemaining = sp.subtotal - (sp.paidAmount || 0)
          if (seatRemaining > 0) {
            const applied = Math.min(remaining, seatRemaining)
            sp.paidAmount = (sp.paidAmount || 0) + applied
            remaining -= applied
          }
        }
      })
      
      // Robust check for all seats to ensure status is updated
      order.seatPayments.forEach((sp: any) => {
        if (sp.paidAmount >= sp.subtotal) {
          sp.status = "paid"
          if (!sp.paidAt) sp.paidAt = new Date()
        }
      })
      order.markModified("seatPayments")

      // Sync paidQuantity on items proportionally so completion check works
      if (order.seatPayments.every((sp: any) => sp.status === "paid")) {
        order.items.forEach((i: any) => { i.paidQuantity = i.quantity })
        order.markModified("items")
      }

      paymentRecord = { ...paymentRecord, amount: amountApplied, cashChange, seatNos }
      order.payments.push(paymentRecord)

      const totalPaid = previouslyPaid + amountApplied
      const isCompleted = totalPaid >= order.totalAmount - 0.01

      if (isCompleted) {
        order.paymentStatus = "paid"
        order.status = "completed"
        if (order.tableId) await Table.findByIdAndUpdate(order.tableId, { status: "available" })
        
        // Force sync all items and seats for UI consistency
        order.seatPayments.forEach((sp: any) => { sp.status = "paid"; sp.paidAmount = sp.subtotal; if (!sp.paidAt) sp.paidAt = new Date() })
        order.items.forEach((i: any) => { i.paidQuantity = i.quantity })
        order.markModified("seatPayments")
        order.markModified("items")
      } else {
        order.paymentStatus = "partial"
        order.status = "partially_paid"
      }

      await order.save()
      await recordPaymentToShift(accountId, branchId, staffId, cashTendered, cashChange, "cash", orderId)

      return { success: true, cashChange, isCompleted }
    }

    // ── Mode B: item-based ──────────────────────────────────────────────
    const itemsToPay = target as { menuId: string; seat: number; quantity: number }[]

    // Calculate the raw (pre-tax) price totals for proportion
    let totalRawPrice = 0
    order.items.forEach((i: any) => {
      const addTotal = (i.additionals || []).reduce((a: number, x: any) => a + x.price, 0)
      const unitNet = (i.price + addTotal) - ((i.discountAmount || 0) / i.quantity)
      totalRawPrice += unitNet * i.quantity
    })

    let selectedRawPrice = 0
    const actualItemsToPay: { menuId: string; seat: number; quantity: number }[] = []

    itemsToPay.forEach(target => {
      const orderItem = order.items.find(
        (i: any) => i.menuId === target.menuId && (i.seat || 1) === target.seat
      )
      if (!orderItem) return
      const qty = Math.min(target.quantity, orderItem.quantity - (orderItem.paidQuantity || 0))
      if (qty <= 0) return
      actualItemsToPay.push({ menuId: target.menuId, seat: target.seat, quantity: qty })
      const addTotal = (orderItem.additionals || []).reduce((a: number, x: any) => a + x.price, 0)
      const unitNet = (orderItem.price + addTotal) - ((orderItem.discountAmount || 0) / orderItem.quantity)
      selectedRawPrice += unitNet * qty
    })

    if (actualItemsToPay.length === 0) return { success: false, message: "Tidak ada item valid yang dipilih." }

    const remainingGrandTotal = order.totalAmount - previouslyPaid
    const allUnpaidRawPrice = (() => {
      let raw = 0
      order.items.forEach((i: any) => {
        const unpaidQty = i.quantity - (i.paidQuantity || 0)
        if (unpaidQty <= 0) return
        const addTotal = (i.additionals || []).reduce((a: number, x: any) => a + x.price, 0)
        const unitNet = (i.price + addTotal) - ((i.discountAmount || 0) / i.quantity)
        raw += unitNet * unpaidQty
      })
      return raw
    })()

    // If all remaining items are selected, pay the exact remaining to avoid rounding drift
    const isPayingAllRemaining = actualItemsToPay.every(t => {
      const oi = order.items.find((i: any) => i.menuId === t.menuId && (i.seat || 1) === t.seat)
      return oi && t.quantity >= (oi.quantity - (oi.paidQuantity || 0))
    }) && actualItemsToPay.length === order.items.filter((i: any) => (i.paidQuantity || 0) < i.quantity).length

    if (isPayingAllRemaining) {
      totalDue = remainingGrandTotal
    } else {
      const proportion = totalRawPrice > 0 ? selectedRawPrice / totalRawPrice : 0
      totalDue = Math.round(order.totalAmount * proportion)
    }

    if (totalDue <= 0) return { success: false, message: "Tidak ada tagihan untuk item terpilih." }

    const amountApplied = Math.min(cashTendered, totalDue)
    const cashChange = cashTendered > totalDue ? cashTendered - totalDue : 0

    // Update paidQuantity
    actualItemsToPay.forEach(t => {
      const orderItem = order.items.find((i: any) => i.menuId === t.menuId && (i.seat || 1) === t.seat)
      if (orderItem) orderItem.paidQuantity = (orderItem.paidQuantity || 0) + t.quantity
    })
    order.markModified("items")

    paymentRecord = { ...paymentRecord, amount: amountApplied, cashChange, itemsPaid: actualItemsToPay }
    order.payments.push(paymentRecord)

    const totalPaid = previouslyPaid + amountApplied
    const isCompleted = totalPaid >= order.totalAmount - 0.01

    if (isCompleted) {
      order.paymentStatus = "paid"
      order.status = "completed"
      if (order.tableId) await Table.findByIdAndUpdate(order.tableId, { status: "available" })
      
      // Force sync all items and seats for UI consistency
      order.seatPayments.forEach((sp: any) => { sp.status = "paid"; sp.paidAmount = sp.subtotal; if (!sp.paidAt) sp.paidAt = new Date() })
      order.items.forEach((i: any) => { i.paidQuantity = i.quantity })
      order.markModified("seatPayments")
      order.markModified("items")
    } else {
      order.paymentStatus = "partial"
      order.status = "partially_paid"
    }

    await order.save()
    await recordPaymentToShift(accountId, branchId, staffId, cashTendered, cashChange, "cash", orderId)

    return { success: true, cashChange, isCompleted }
  } catch (error: any) {
    return { success: false, message: error.message }
  }
}

// ─── Record Non-Cash (supports both seat and item modes) ─────────────────────
export async function recordNonCashPaymentToShiftAction(
  orderId: string,
  amount: number,
  method: "qris" | "credit_card" | "debit_card" | "e_wallet" | "other",
  target: number[] | "all" | { menuId: string; seat: number; quantity: number }[]
) {
  try {
    const session = await getStaffSession()
    if (!session) return { success: false, message: "Sesi tidak valid." }

    await connectToDatabase()
    const { staffId, branchId, accountId } = session

    const order = await Order.findOne({ _id: orderId, accountId, branchId })
    if (!order) return { success: false, message: "Pesanan tidak ditemukan." }

    let paymentRecord: any = { method, amount }

    // Seat-based mode
    if (target === "all" || (Array.isArray(target) && (target.length === 0 || typeof target[0] === "number"))) {
      const seatNos: number[] = target === "all"
        ? order.seatPayments.map((sp: any) => sp.seatNo)
        : (target as number[])

      // Mark those seats as paid
      order.seatPayments.forEach((sp: any) => {
        if (seatNos.includes(sp.seatNo) && sp.status === "unpaid") {
          sp.paidAmount = sp.subtotal
          sp.status = "paid"
          sp.paidAt = new Date()
        }
      })
      order.markModified("seatPayments")

      if (order.seatPayments.every((sp: any) => sp.status === "paid")) {
        order.items.forEach((i: any) => { i.paidQuantity = i.quantity })
        order.markModified("items")
      }

      paymentRecord.seatNos = seatNos
    } else {
      // Item-based mode
      const itemsToPay = target as { menuId: string; seat: number; quantity: number }[]
      itemsToPay.forEach(t => {
        const orderItem = order.items.find((i: any) => i.menuId === t.menuId && (i.seat || 1) === t.seat)
        if (orderItem) orderItem.paidQuantity = Math.min((orderItem.paidQuantity || 0) + t.quantity, orderItem.quantity)
      })
      order.markModified("items")
      paymentRecord.itemsPaid = itemsToPay
    }

    order.payments.push(paymentRecord)

    const previouslyPaid = order.payments.reduce((acc: number, p: any) => acc + (p.amount || 0), 0)
    // For non-cash, amount passed in represents the amount being paid for this specific non-cash transaction.
    // wait, previouslyPaid already includes this transaction since we just pushed it!
    const isCompleted = previouslyPaid >= order.totalAmount - 0.01

    if (isCompleted) {
      order.paymentStatus = "paid"
      order.status = "completed"
      if (order.tableId) await Table.findByIdAndUpdate(order.tableId, { status: "available" })
      
      // Force sync all items and seats for UI consistency
      order.seatPayments.forEach((sp: any) => { sp.status = "paid"; sp.paidAmount = sp.subtotal; if (!sp.paidAt) sp.paidAt = new Date() })
      order.items.forEach((i: any) => { i.paidQuantity = i.quantity })
      order.markModified("seatPayments")
      order.markModified("items")
    } else {
      order.paymentStatus = "partial"
      order.status = "partially_paid"
    }

    await order.save()

    const shift = await Shift.findOne({ accountId, branchId, staffId, status: "open" })
    if (shift) {
      shift.nonCashTransactions.push({ method, amount, orderId })
      await shift.save()
    }

    return { success: true }
  } catch (error: any) {
    return { success: false, message: error.message }
  }
}

// ─── Webhook helper (no session) ─────────────────────────────────────────────
export async function recordNonCashToShiftByOrder(orderId: string, amount: number, method: string) {
  try {
    await connectToDatabase()
    const order = await Order.findById(orderId)
    if (!order) return { success: false, message: "Order not found" }

    const shift = await Shift.findOne({ accountId: order.accountId, branchId: order.branchId, status: "open" })
    if (shift) {
      shift.nonCashTransactions.push({ method, amount, orderId: order._id.toString() })
      await shift.save()
    }
    return { success: true }
  } catch (error: any) {
    return { success: false, message: error.message }
  }
}

// ─── Update Checkout (discounts, promo, taxes) ───────────────────────────────
export async function updateOrderCheckoutAction(
  orderId: string,
  itemDiscounts: { menuId: string; seat: number; discountAmount: number }[],
  selectedPromoId: string
) {
  try {
    const session = await getStaffSession()
    if (!session) return { success: false, message: "Sesi tidak valid." }

    await connectToDatabase()
    const { branchId, accountId } = session

    const order = await Order.findOne({ _id: orderId, accountId, branchId })
    if (!order) return { success: false, message: "Pesanan tidak ditemukan." }

    if (order.status !== "active") {
      return { success: false, message: "Hanya pesanan aktif yang dapat diubah detail pembayarannya." }
    }

    // 1. Update item discounts
    order.items.forEach((item: any) => {
      const discountInput = itemDiscounts.find(
        (d) => d.menuId === item.menuId && d.seat === (item.seat || 1)
      )
      if (discountInput) {
        const maxDiscount = item.price * item.quantity
        item.discountAmount = Math.min(discountInput.discountAmount || 0, maxDiscount)
      } else {
        item.discountAmount = 0
      }
    })

    // 2. Calculate subtotals
    let exclusiveSubtotal = 0
    let inclusiveSubtotal = 0
    order.items.forEach((item: any) => {
      const additionalsTotal = (item.additionals || []).reduce((a: number, x: any) => a + x.price, 0)
      const itemNet = ((item.price + additionalsTotal) * item.quantity) - (item.discountAmount || 0)
      if (item.taxIncluded) inclusiveSubtotal += itemNet
      else exclusiveSubtotal += itemNet
    })

    const baseSubtotal = exclusiveSubtotal + inclusiveSubtotal

    // 3. Promotions
    let promoDiscount = 0
    let appliedPromotions: any[] = []
    if (selectedPromoId) {
      const promo = await Promotion.findOne({ _id: selectedPromoId, accountId, branchId })
      if (promo && baseSubtotal >= (promo.minPurchaseAmount || 0)) {
        promoDiscount = promo.discountType === "percentage"
          ? baseSubtotal * (promo.discountValue / 100)
          : promo.discountValue
        if (promo.maxDiscountAmount && promoDiscount > promo.maxDiscountAmount) promoDiscount = promo.maxDiscountAmount
        appliedPromotions.push({
          promotionId: promo._id, name: promo.name,
          type: promo.discountType, value: promo.discountValue, amountDeducted: promoDiscount
        })
      }
    }

    const totalAfterPromo = baseSubtotal - promoDiscount
    const inclusiveRatio = baseSubtotal > 0 ? inclusiveSubtotal / baseSubtotal : 0
    const inclusiveAfterPromo = totalAfterPromo * inclusiveRatio

    // 4. Taxes
    const dbTaxes = await Tax.find({ accountId }).lean()
    let totalTaxAmount = 0
    const calculatedTaxes = dbTaxes.map((tax: any) => {
      const amount = inclusiveAfterPromo * (tax.percentage / 100)
      totalTaxAmount += amount
      return { name: tax.name, percentage: tax.percentage, amount }
    })

    const grandTotal = totalAfterPromo + totalTaxAmount
    const totalItemDiscountAmount = order.items.reduce((sum: number, item: any) => sum + (item.discountAmount || 0), 0)

    // 5. Update order fields
    order.subtotal = baseSubtotal
    order.totalDiscountAmount = totalItemDiscountAmount + promoDiscount
    order.appliedPromotions = appliedPromotions
    order.taxes = calculatedTaxes
    order.totalAmount = grandTotal

    // 6. Recalculate seatPayments (preserve paid seats, rebalance unpaid)
    if (order.seatPayments && order.seatPayments.length > 0) {
      const seatNos = [...new Set(order.items.map((i: any) => i.seat || 1))] as number[]

      let totalOrderSubtotal = 0
      const seatSubtotals: Record<number, number> = {}
      seatNos.forEach((seatNo: number) => {
        const seatItems = order.items.filter((i: any) => (i.seat || 1) === seatNo)
        const sTotal = seatItems.reduce((acc: number, i: any) => {
          const addTotal = (i.additionals || []).reduce((a: number, x: any) => a + x.price, 0)
          return acc + ((i.price + addTotal) * i.quantity) - (i.discountAmount || 0)
        }, 0)
        seatSubtotals[seatNo] = sTotal
        totalOrderSubtotal += sTotal
      })

      let remainingTotal = grandTotal
      const newSeatPayments = seatNos.map((seatNo: number, index: number) => {
        // Preserve existing paid seat
        const existing = order.seatPayments.find((sp: any) => sp.seatNo === seatNo && sp.status === "paid")
        if (existing) return existing

        let finalSeatAmount = 0
        if (totalOrderSubtotal > 0) {
          if (index === seatNos.length - 1) {
            finalSeatAmount = remainingTotal
          } else {
            const ratio = seatSubtotals[seatNo] / totalOrderSubtotal
            finalSeatAmount = Math.round(grandTotal * ratio)
            remainingTotal -= finalSeatAmount
          }
        }
        return { seatNo, subtotal: finalSeatAmount, status: "unpaid", paidAmount: 0, midtransOrderId: "", paidAt: null }
      })

      order.seatPayments = newSeatPayments
    } else {
      // Initialize seatPayments if it didn't exist (e.g. old orders)
      const seatNos = [...new Set(order.items.map((i: any) => i.seat || 1))] as number[]
      let totalOrderSubtotal = 0
      const seatSubtotals: Record<number, number> = {}
      seatNos.forEach((seatNo: number) => {
        const seatItems = order.items.filter((i: any) => (i.seat || 1) === seatNo)
        const sTotal = seatItems.reduce((acc: number, i: any) => {
          const addTotal = (i.additionals || []).reduce((a: number, x: any) => a + x.price, 0)
          return acc + ((i.price + addTotal) * i.quantity) - (i.discountAmount || 0)
        }, 0)
        seatSubtotals[seatNo] = sTotal
        totalOrderSubtotal += sTotal
      })
      let remainingTotal = grandTotal
      order.seatPayments = seatNos.map((seatNo: number, index: number) => {
        let finalSeatAmount = 0
        if (totalOrderSubtotal > 0) {
          if (index === seatNos.length - 1) finalSeatAmount = remainingTotal
          else {
            const ratio = seatSubtotals[seatNo] / totalOrderSubtotal
            finalSeatAmount = Math.round(grandTotal * ratio)
            remainingTotal -= finalSeatAmount
          }
        }
        return { seatNo, subtotal: finalSeatAmount, status: "unpaid", paidAmount: 0, midtransOrderId: "", paidAt: null }
      })
    }

    await order.save()
    return { success: true, data: JSON.parse(JSON.stringify(order)) }
  } catch (error: any) {
    return { success: false, message: error.message }
  }
}
