"use server"

import { connectToDatabase } from "@/lib/mongodb"
import Order from "@/model/order"
import { cookies } from "next/headers"

/**
 * Helper: Ambil session token staff
 */
async function getStaffSession() {
  const cookieStore = await cookies()
  const token = cookieStore.get("staff_session_token")?.value
  if (!token) return null
  const [staffId, branchId, accountId] = token.split("|")
  if (!staffId || !branchId || !accountId) return null
  return { staffId, branchId, accountId }
}

/**
 * Mengambil semua order yang belum dihidangkan sepenuhnya.
 * Target order: status = active atau partially_paid.
 * Target items: status = pending, preparing, atau ready.
 */
export async function getKdsOrdersAction() {
  try {
    const session = await getStaffSession()
    if (!session) return { success: false, message: "Sesi tidak valid." }

    await connectToDatabase()
    const { branchId, accountId } = session

    const orders = await Order.find({
      accountId,
      branchId,
      status: { $in: ["active", "partially_paid"] },
      "items.status": { $in: ["pending", "preparing", "ready"] }
    }).sort({ createdAt: 1 }).lean()

    // Kita hanya mengambil items yang masuk kriteria KDS, tapi untuk 
    // tampilan order, lebih baik kirim semua lalu difilter di frontend.
    // Atau filter di sini agar payload lebih ringan.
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
