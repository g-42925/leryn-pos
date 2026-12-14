"use server"

import { connectToDatabase } from "@/lib/mongodb"
import Order from "@/model/order"
import Shift from "@/model/shift"
import Tax from "@/model/tax"
import { awardPointsForOrder } from "@/lib/loyalty-service"
import { logAudit } from "@/lib/audit"
import Promotion from "@/model/promotion"
import OrderSettings from "@/model/order-settings"
import { getStaffSession as getVerifiedStaffSession } from "@/lib/auth"
import { applyNonCashPayment, finalizeOrderStatus, freeTableIfCompleted, normalizeTarget, type PaymentTarget } from "@/lib/payment"
import { computeTotals } from "@/lib/pricing"
import { allocateSeatPayments } from "@/lib/split-bill"

async function getStaffSession() {
  const session = await getVerifiedStaffSession()
  if (!session || !session.branchId) return null
  return { staffId: session.sub, branchId: session.branchId, accountId: session.accountId }
}

async function getOpenShift(accountId: string, branchId: string, staffId: string) {
  return Shift.findOne({ accountId, branchId, staffId, status: "open" })
}

async function recordCashToShift(params: {
  accountId: string
  branchId: string
  staffId: string
  shiftId: string
  cashTendered: number
  cashChange: number
  orderNumber: string
}) {
  const shift = await Shift.findOne({
    _id: params.shiftId,
    accountId: params.accountId,
    branchId: params.branchId,
    status: "open",
  })
  if (!shift) return false

  shift.cashDrawerTransactions.push({
    type: "in",
    amount: params.cashTendered,
    reason: `Pembayaran tunai Order ${params.orderNumber}`,
  })
  shift.expectedCash += params.cashTendered

  if (params.cashChange > 0) {
    shift.cashDrawerTransactions.push({
      type: "out",
      amount: params.cashChange,
      reason: `Kembalian Order ${params.orderNumber}`,
    })
    shift.expectedCash -= params.cashChange
  }

  await shift.save()
  return true
}

// ─── PEMBAYARAN TUNAI ───────────────────────────────────────────────────────
export async function processCashPaymentAction(
  orderId: string,
  target: PaymentTarget,
  cashTendered: number
) {
  try {
    const session = await getStaffSession()
    if (!session) return { success: false, message: "Sesi tidak valid." }
    const { staffId, branchId, accountId } = session

    if (!Number.isFinite(cashTendered) || cashTendered <= 0) {
      return { success: false, message: "Nominal tunai tidak valid." }
    }

    const shift = await getOpenShift(accountId, branchId, staffId)
    if (!shift) {
      return { success: false, message: "Buka shift terlebih dahulu sebelum menerima pembayaran." }
    }

    await connectToDatabase()
    const order = await Order.findOne({ _id: orderId, accountId, branchId })
    if (!order) return { success: false, message: "Pesanan tidak ditemukan." }
    if (order.status === "completed") return { success: false, message: "Pesanan sudah lunas." }

    const normalized = normalizeTarget(order, target)
    if (normalized.due <= 0) return { success: false, message: "Tidak ada tagihan yang tersisa." }

    const amountApplied = Math.min(Math.round(cashTendered), normalized.due)
    const change = Math.max(0, Math.round(cashTendered) - amountApplied)

    let remaining = amountApplied
    order.seatPayments.forEach((sp: any) => {
      if (normalized.seatNos.includes(sp.seatNo) && sp.status !== "paid" && remaining > 0) {
        const seatRemaining = Math.max(0, (sp.subtotal || 0) - (sp.paidAmount || 0))
        const usage = Math.min(remaining, seatRemaining)
        sp.paidAmount = (sp.paidAmount || 0) + usage
        remaining -= usage
        if (sp.paidAmount >= sp.subtotal) {
          sp.status = "paid"
          sp.paidAt = new Date()
        }
      }
    })
    order.markModified("seatPayments")

    normalized.items.forEach((targetItem) => {
      const orderItem = order.items.find(
        (i: any) => i.menuId === targetItem.menuId && (i.seat || 1) === targetItem.seat
      )
      if (!orderItem) return
      orderItem.paidQuantity = Math.min(
        (orderItem.paidQuantity || 0) + targetItem.quantity,
        orderItem.quantity
      )
    })
    order.markModified("items")

    order.payments.push({
      method: "cash",
      amount: amountApplied,
      seatNos: normalized.seatNos,
      itemsPaid: normalized.items,
      cashTendered: Math.round(cashTendered),
      cashChange: change,
    })

    const isCompleted = finalizeOrderStatus(order)
    await order.save()
    await freeTableIfCompleted(order)

    if (isCompleted && order.customerPhone) {
      await awardPointsForOrder({
        accountId,
        branchId: String(branchId),
        orderId: String(order._id),
        totalAmount: order.totalAmount || 0,
        customerPhone: order.customerPhone,
        customerName: order.customerName,
      }).catch((err) => console.error("[Loyalty] award failed:", err?.message))
    }

    await logAudit({
      accountId,
      branchId: String(branchId),
      actorType: "staff",
      actorId: String(staffId),
      action: "payment.cash",
      entity: "order",
      entityId: String(order._id),
      details: { cashTendered, totalAmount: order.totalAmount, completed: isCompleted },
    })

    const recorded = await recordCashToShift({
      accountId,
      branchId,
      staffId,
      shiftId: shift._id.toString(),
      cashTendered: Math.round(cashTendered),
      cashChange: change,
      orderNumber: order.orderNumber || `#${order._id.toString().slice(-6).toUpperCase()}`,
    })
    if (!recorded) {
      return { success: true, message: "Pembayaran tersimpan, tetapi shift kasir sudah ditutup dan tidak tercatat di laci." }
    }

    return {
      success: true,
      message: isCompleted ? "Pembayaran lunas." : "Pembayaran sebagian tercatat.",
      data: {
        change,
        isCompleted,
        paidAmount: amountApplied,
      },
    }
  } catch (error: any) {
    return { success: false, message: error.message }
  }
}

// ─── PEMBAYARAN NON-TUNAI (dipicu client setelah Midtrans sukses) ───────────
export async function recordNonCashPaymentToShiftAction(
  orderId: string,
  amount: number,
  method: string,
  target: PaymentTarget,
  referenceId?: string
) {
  try {
    const session = await getStaffSession()
    if (!session) return { success: false, message: "Sesi tidak valid." }
    const { staffId, branchId, accountId } = session

    const shift = await getOpenShift(accountId, branchId, staffId)
    if (!shift) {
      return { success: false, message: "Buka shift terlebih dahulu sebelum menerima pembayaran." }
    }

    const result = await applyNonCashPayment({
      orderId,
      accountId,
      branchId,
      amount,
      method: method as any,
      target,
      referenceId,
      staffId,
      shiftId: shift._id.toString(),
    })

    if (!result.success) return { success: false, message: result.message }

    const order = await Order.findOne({ _id: orderId, accountId, branchId })
    if (order) await freeTableIfCompleted(order)

    return { success: true, message: result.message, data: { isCompleted: result.isCompleted } }
  } catch (error: any) {
    return { success: false, message: error.message }
  }
}

// ─── Webhook helper: dicatat oleh route webhook setelah signature valid ─────
export async function recordNonCashToShiftByOrder(
  orderId: string,
  amount: number,
  method: string,
  referenceId?: string
) {
  try {
    await connectToDatabase()
    const order = await Order.findById(orderId).lean()
    if (!order) return { success: false, message: "Order not found" }

    const result = await applyNonCashPayment({
      orderId,
      accountId: order.accountId,
      branchId: order.branchId,
      amount,
      method: method as any,
      target: order.seatPayments?.length ? "all" : "all_items",
      referenceId,
      staffId: order.pendingNonCash?.staffId,
      shiftId: order.pendingNonCash?.shiftId,
    })
    if (result.success) {
      const updated = await Order.findById(orderId)
      if (updated) {
        await freeTableIfCompleted(updated)
        if (updated.status === "completed" && updated.customerPhone) {
          await awardPointsForOrder({
            accountId: updated.accountId,
            branchId: String(updated.branchId),
            orderId: String(updated._id),
            totalAmount: updated.totalAmount || 0,
            customerPhone: updated.customerPhone,
            customerName: updated.customerName,
          }).catch((err) => console.error("[Loyalty] award failed:", err?.message))
        }
      }
    }
    return result
  } catch (error: any) {
    return { success: false, message: error.message }
  }
}

// ─── Update Checkout (diskon, promo, service charge, pajak) ─────────────────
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

    if (order.status !== "active" && order.status !== "partially_paid") {
      return { success: false, message: "Hanya pesanan aktif yang dapat diubah detail pembayarannya." }
    }

    // 1. Diskon per item
    order.items.forEach((item: any) => {
      const discountInput = itemDiscounts.find(
        (d) => d.menuId === item.menuId && d.seat === (item.seat || 1)
      )
      if (discountInput) {
        const maxDiscount = (item.price + (item.additionals || []).reduce((a: number, x: any) => a + x.price, 0)) * item.quantity
        item.discountAmount = Math.max(0, Math.min(discountInput.discountAmount || 0, maxDiscount))
      } else {
        item.discountAmount = 0
      }
    })

    const totalsPreview = computeTotals({ items: order.items, taxes: [] })

    // 2. Promosi
    let promoDiscount = 0
    const appliedPromotions: any[] = []
    if (selectedPromoId) {
      const promo = await Promotion.findOne({ _id: selectedPromoId, accountId, branchId })
      if (!promo) return { success: false, message: "Promosi tidak ditemukan." }
      if (totalsPreview.baseSubtotal < (promo.minPurchaseAmount || 0)) {
        return { success: false, message: "Belanja belum memenuhi syarat minimum promosi." }
      }
      promoDiscount = promo.discountType === "percentage"
        ? totalsPreview.baseSubtotal * (promo.discountValue / 100)
        : promo.discountValue
      if (promo.maxDiscountAmount && promoDiscount > promo.maxDiscountAmount) {
        promoDiscount = promo.maxDiscountAmount
      }
      promoDiscount = Math.min(promoDiscount, totalsPreview.baseSubtotal)
      appliedPromotions.push({
        promotionId: promo._id,
        name: promo.name,
        type: promo.discountType,
        value: promo.discountValue,
        amountDeducted: promoDiscount,
      })
    }

    // 3. Service charge sesuai tipe order + cabang
    const settings = await OrderSettings.findOne({ accountId, branchId }).lean()
    const charges = order.orderType === "take-away"
      ? (settings as any)?.takeAway?.serviceCharges || []
      : (settings as any)?.dineIn?.serviceCharges || []

    const dbTaxes = await Tax.find({ accountId }).lean()

    const totals = computeTotals({
      items: order.items,
      taxes: dbTaxes.map((tax: any) => ({ name: tax.name, percentage: tax.percentage })),
      serviceCharges: charges.map((c: any) => ({ name: c.name, percentage: c.percentage })),
      promoDiscount,
    })

    // 4. Tolak penurunan total di bawah yang sudah dibayar
    const paidTotal = order.payments.reduce((sum: number, p: any) => sum + (p.amount || 0), 0)
    if (paidTotal > totals.grandTotal + 0.01) {
      return {
        success: false,
        message: "Total baru lebih kecil dari pembayaran yang sudah diterima. Refund dulu sebelum mengubah diskon.",
      }
    }

    // 5. Simpan field order
    order.subtotal = totals.baseSubtotal
    order.totalDiscountAmount = totals.totalDiscountAmount
    order.appliedPromotions = appliedPromotions
    order.serviceCharges = totals.serviceCharges
    order.taxes = totals.taxes
    order.totalAmount = totals.grandTotal

    // 6. Bagi ulang subtotal kursi tanpa mengubah kursi yang sudah lunas
    const seatNos = [...new Set(order.items.map((i: any) => i.seat || 1))] as number[]
    if (seatNos.length > 0) {
      const existingBySeat = new Map<number, any>(
        (order.seatPayments || []).map((sp: any) => [sp.seatNo, sp])
      )
      const allocations = allocateSeatPayments(
        seatNos.map((seatNo) => {
          const seatItems = order.items.filter((i: any) => (i.seat || 1) === seatNo)
          const rawSubtotal = seatItems.reduce((acc: number, i: any) => {
            const addTotal = (i.additionals || []).reduce((a: number, x: any) => a + x.price, 0)
            return acc + ((i.price + addTotal) * i.quantity) - (i.discountAmount || 0)
          }, 0)
          const existing = existingBySeat.get(seatNo)
          return {
            seatNo,
            rawSubtotal,
            paid: existing?.status === "paid",
            paidSubtotal: existing?.paidAmount || existing?.subtotal || 0,
          }
        }),
        totals.grandTotal
      )

      order.seatPayments = allocations.map((seat) => {
        const existing = existingBySeat.get(seat.seatNo)
        return {
          seatNo: seat.seatNo,
          subtotal: seat.subtotal,
          status: seat.status,
          paidAmount: seat.status === "paid" ? seat.subtotal : existing?.paidAmount || 0,
          midtransTransactionId: existing?.midtransTransactionId || "",
          paidAt: seat.status === "paid" ? existing?.paidAt || new Date() : null,
        }
      })
    }

    await order.save()
    return { success: true, data: JSON.parse(JSON.stringify(order)) }
  } catch (error: any) {
    return { success: false, message: error.message }
  }
}
