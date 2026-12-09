"use server"

import { connectToDatabase } from "@/lib/mongodb"
import Order from "@/model/order"
import Shift from "@/model/shift"
import Staff from "@/model/staff"
import { getStaffSession as getVerifiedStaffSession } from "@/lib/auth"

/**
 * Helper: Ambil session token staff
 */
async function getStaffSession() {
  const session = await getVerifiedStaffSession()
  if (!session || !session.branchId) return null
  return { staffId: session.sub, branchId: session.branchId, accountId: session.accountId }
}

/**
 * Ambil semua shift yang sedang OPEN di branch ini.
 * Digunakan KDS untuk menampilkan pilihan shift kasir.
 */
export async function getOpenShiftsAction() {
  try {
    const session = await getStaffSession()
    if (!session) return { success: false, message: "Sesi tidak valid.", data: [] }

    await connectToDatabase()
    const { branchId, accountId } = session

    const shifts = await Shift.find({ accountId, branchId, status: "open" })
      .sort({ openedAt: 1 })
      .lean()

    // Enrich with staff name for display
    const staffIds = [...new Set(shifts.map((s: any) => s.staffId))]
    const staffList = await Staff.find({ _id: { $in: staffIds } }).lean()
    const staffMap: Record<string, string> = {}
    staffList.forEach((s: any) => {
      staffMap[s._id.toString()] = s.name || s.username || s._id.toString()
    })

    const enriched = shifts.map((s: any) => ({
      _id: s._id.toString(),
      staffId: s.staffId,
      staffName: staffMap[s.staffId] || "Kasir",
      openedAt: s.openedAt,
      orderCounter: s.orderCounter ?? 0,
    }))

    return { success: true, data: enriched }
  } catch (error: any) {
    return { success: false, message: error.message, data: [] }
  }
}

/**
 * Mengambil semua order yang belum dihidangkan sepenuhnya.
 * Target order: status = active atau partially_paid.
 * Target items: status = pending, preparing, atau ready.
 * Optional: filter by shiftId untuk dapur melihat hanya pesanan shift tertentu.
 */
export async function getKdsOrdersAction(shiftId?: string) {
  try {
    const session = await getStaffSession()
    if (!session) return { success: false, message: "Sesi tidak valid." }

    await connectToDatabase()
    const { branchId, accountId } = session

    const query: any = {
      accountId,
      branchId,
      status: { $in: ["active", "partially_paid"] },
      "items.status": { $in: ["pending", "preparing", "ready"] },
    }

    // Jika shiftId dipilih, filter hanya pesanan dari shift tersebut
    if (shiftId) {
      query.shiftId = shiftId
    }

    const orders = await Order.find(query).sort({ createdAt: 1 }).lean()

    const filteredOrders = orders.map((order: any) => {
      return {
        ...order,
        _id: order._id.toString(),
        items: order.items.map((item: any) => ({
          ...item,
          _id: item._id.toString()
        }))
      }
    })

    return { success: true, data: filteredOrders }
  } catch (error: any) {
    return { success: false, message: error.message }
  }
}

/**
 * Mengupdate status dari 1 item di dalam order.
 */
export async function updateOrderItemStatusAction(orderId: string, itemId: string, newStatus: string) {
  try {
    const session = await getStaffSession()
    if (!session) return { success: false, message: "Sesi tidak valid." }

    await connectToDatabase()
    const { branchId, accountId } = session

    const order = await Order.findOne({ _id: orderId, accountId, branchId })
    if (!order) return { success: false, message: "Order tidak ditemukan." }

    const item = order.items.find((i: any) => i._id.toString() === itemId)
    if (!item) return { success: false, message: "Item tidak ditemukan." }

    item.status = newStatus
    
    // Update timestamps otomatis
    if (newStatus === "ready" && !item.preparedAt) {
      item.preparedAt = new Date()
    } else if (newStatus === "served" && !item.servedAt) {
      item.servedAt = new Date()
    } else if (newStatus === "pending") {
      item.preparedAt = null
      item.servedAt = null
    }

    order.markModified("items")
    await order.save()

    return { success: true }
  } catch (error: any) {
    return { success: false, message: error.message }
  }
}
