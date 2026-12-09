import { connectToDatabase } from "@/lib/mongodb"
import Order from "@/model/order"
import Shift from "@/model/shift"
import Table from "@/model/table"

export type NonCashMethod = "qris" | "credit_card" | "debit_card" | "e_wallet" | "other"

export type PaymentTarget =
  | number[]
  | "all"
  | "all_items"
  | { menuId: string; seat: number; quantity: number }[]

export interface NonCashPaymentInput {
  orderId: string
  accountId?: string
  branchId?: string
  amount: number
  method: NonCashMethod
  target: PaymentTarget
  referenceId?: string
  staffId?: string
  shiftId?: string
}

interface NormalizedTarget {
  seatNos: number[]
  items: { menuId: string; seat: number; quantity: number }[]
  due: number
}

function round(value: number) {
  return Math.round(value)
}

function paidTotal(order: any): number {
  return round((order.payments || []).reduce((sum: number, p: any) => sum + (p.amount || 0), 0))
}

/** Hitung kursi/item mana yang dibayar dan berapa nominal yang menjadi hak pembayaran ini. */
export function normalizeTarget(order: any, target: PaymentTarget): NormalizedTarget {
  const hasSeats = Array.isArray(order.seatPayments) && order.seatPayments.length > 0
  const remainingTotal = Math.max(0, round(order.totalAmount - paidTotal(order)))

  if (hasSeats && (target === "all" || (Array.isArray(target) && (target.length === 0 || typeof target[0] === "number")))) {
    const seatNos = target === "all"
      ? order.seatPayments.filter((sp: any) => sp.status !== "paid").map((sp: any) => sp.seatNo)
      : (target as number[])
    const due = order.seatPayments
      .filter((sp: any) => seatNos.includes(sp.seatNo))
      .reduce((sum: number, sp: any) => sum + Math.max(0, (sp.subtotal || 0) - (sp.paidAmount || 0)), 0)
    return { seatNos, items: [], due: round(due) }
  }

  if (target === "all" || target === "all_items") {
    const items = order.items
      .filter((i: any) => (i.paidQuantity || 0) < i.quantity)
      .map((i: any) => ({
        menuId: i.menuId,
        seat: i.seat || 1,
        quantity: i.quantity - (i.paidQuantity || 0),
      }))
    return { seatNos: [], items, due: remainingTotal }
  }

  const items = target as { menuId: string; seat: number; quantity: number }[]
  let selectedRaw = 0
  let unpaidRaw = 0
  const accepted: { menuId: string; seat: number; quantity: number }[] = []

  for (const item of order.items) {
    const addTotal = (item.additionals || []).reduce((sum: number, add: any) => sum + (add.price || 0), 0)
    const unitNet = (item.price + addTotal) - ((item.discountAmount || 0) / (item.quantity || 1))
    unpaidRaw += unitNet * (item.quantity - (item.paidQuantity || 0))
  }

  for (const wanted of items) {
    const orderItem = order.items.find(
      (i: any) => i.menuId === wanted.menuId && (i.seat || 1) === wanted.seat
    )
    if (!orderItem) continue
    const qty = Math.min(wanted.quantity, orderItem.quantity - (orderItem.paidQuantity || 0))
    if (qty <= 0) continue
    accepted.push({ menuId: wanted.menuId, seat: wanted.seat, quantity: qty })
    const addTotal = (orderItem.additionals || []).reduce((sum: number, add: any) => sum + (add.price || 0), 0)
    const unitNet = (orderItem.price + addTotal) - ((orderItem.discountAmount || 0) / orderItem.quantity)
    selectedRaw += unitNet * qty
  }

  const due = unpaidRaw > 0
    ? round(remainingTotal * (selectedRaw / unpaidRaw))
    : remainingTotal

  return { seatNos: [], items: accepted, due }
}

/** Terapkan pembayaran non-tunai secara idempoten. */
export async function applyNonCashPayment(input: NonCashPaymentInput): Promise<{
  success: boolean
  message: string
  applied?: number
  isCompleted?: boolean
  duplicate?: boolean
}> {
  await connectToDatabase()

  const query: Record<string, string> = { _id: input.orderId }
  if (input.accountId) query.accountId = input.accountId
  if (input.branchId) query.branchId = input.branchId

  const order = await Order.findOne(query)
  if (!order) return { success: false, message: "Pesanan tidak ditemukan." }

  if (input.amount <= 0) return { success: false, message: "Nominal pembayaran tidak valid." }

  if (input.referenceId) {
    const duplicate = (order.payments || []).some(
      (p: any) => p.referenceId && p.referenceId === input.referenceId
    )
    if (duplicate) return { success: true, message: "Pembayaran sudah tercatat.", duplicate: true }
  }

  const normalized = normalizeTarget(order, input.target)
  if (normalized.due <= 0) return { success: false, message: "Tidak ada tagihan yang tersisa untuk dibayar." }

  const applied = Math.min(round(input.amount), normalized.due)
  if (applied <= 0) return { success: false, message: "Nominal pembayaran tidak valid." }

  let remaining = applied
  order.seatPayments.forEach((sp: any) => {
    if (normalized.seatNos.includes(sp.seatNo) && sp.status !== "paid" && remaining > 0) {
      const seatRemaining = Math.max(0, (sp.subtotal || 0) - (sp.paidAmount || 0))
      const usage = Math.min(remaining, seatRemaining)
      sp.paidAmount = (sp.paidAmount || 0) + usage
      remaining -= usage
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
    method: input.method,
    amount: applied,
    referenceId: input.referenceId || "",
    seatNos: normalized.seatNos,
    itemsPaid: normalized.items,
  })

  const completed = finalizeOrderStatus(order)
  const shiftId = input.shiftId || order.pendingNonCash?.shiftId
  const staffId = input.staffId || order.pendingNonCash?.staffId
  order.pendingNonCash = {
    referenceId: "",
    staffId: "",
    shiftId: "",
    amount: 0,
    createdAt: null,
  }
  await order.save()

  if (staffId) {
    const shift = shiftId
      ? await Shift.findOne({ _id: shiftId, accountId: order.accountId, branchId: order.branchId, status: "open" })
      : await Shift.findOne({ accountId: order.accountId, branchId: order.branchId, staffId, status: "open" })
    if (shift) {
      shift.nonCashTransactions.push({
        method: input.method,
        amount: applied,
        orderId: order._id.toString(),
      })
      await shift.save()
    }
  }

  return { success: true, message: "Pembayaran tercatat.", applied, isCompleted: completed }
}

/** Sinkronkan status kursi/item, status order, dan meja setelah pembayaran. */
export function finalizeOrderStatus(order: any): boolean {
  const totalPaid = paidTotal(order)
  const completed = totalPaid >= order.totalAmount - 0.01

  order.seatPayments.forEach((sp: any) => {
    if (completed) {
      sp.paidAmount = sp.subtotal
      sp.status = "paid"
      if (!sp.paidAt) sp.paidAt = new Date()
    } else if ((sp.paidAmount || 0) >= (sp.subtotal || 0) - 0.01) {
      sp.status = "paid"
      if (!sp.paidAt) sp.paidAt = new Date()
    } else {
      sp.status = "unpaid"
    }
  })
  order.markModified("seatPayments")

  if (completed) {
    order.items.forEach((i: any) => { i.paidQuantity = i.quantity })
    order.markModified("items")
    order.paymentStatus = "paid"
    order.status = "completed"
  } else if (totalPaid > 0) {
    order.paymentStatus = "partial"
    order.status = "partially_paid"
    // Item dianggap terbayar bila seluruh kursinya lunas.
    if (order.seatPayments.length > 0) {
      order.seatPayments.forEach((sp: any) => {
        if (sp.status !== "paid") return
        order.items.forEach((i: any) => {
          if ((i.seat || 1) === sp.seatNo) i.paidQuantity = i.quantity
        })
      })
      order.markModified("items")
    }
  } else {
    order.paymentStatus = "unpaid"
    order.status = order.status === "draft" ? "draft" : "active"
  }

  return completed
}

export async function freeTableIfCompleted(order: any) {
  if (order.status === "completed" && order.tableId) {
    await Table.findOneAndUpdate(
      { _id: order.tableId, accountId: order.accountId, branchId: order.branchId },
      { status: "available" }
    )
  }
}
