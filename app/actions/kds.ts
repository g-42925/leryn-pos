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
  return { staffId: session.sub, branchId: session.branchId, accountId: session.accountId, module: session.module }
}

function isBarItem(item: any) {
  return item?.kitchenStation === "bar"
}

function filterOrdersByStation(orders: any[], station: "kitchen" | "bar") {
  return orders
    .map((order: any) => ({
      ...order,
      _id: order._id.toString(),
      items: order.items
        .filter((item: any) => (station === "bar" ? isBarItem(item) : !isBarItem(item)))
        .map((item: any) => ({
          ...item,
          _id: item._id.toString()
        }))
    }))
    .filter((order: any) => order.items.length > 0)
}

async function getOrdersByStation(station: "kitchen" | "bar", shiftId?: string) {
  try {
    const session = await getStaffSession()
    if (!session) return { success: false, message: "Sesi tidak valid.", data: [] }

    await connectToDatabase()
    const { branchId, accountId } = session

    const query: any = {
      accountId,
      branchId,
      status: { $in: ["active", "partially_paid", "completed"] },
      "items.status": { $in: ["pending", "preparing", "ready"] },
    }

    if (shiftId) {
      query.shiftId = shiftId
    }

    const orders = await Order.find(query).sort({ createdAt: 1 }).lean()
    return { success: true, data: filterOrdersByStation(orders, station) }
  } catch (error: any) {
    return { success: false, message: error.message, data: [] }
  }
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
  // Hanya item yang diproses kitchen (bukan bar)
  return getOrdersByStation("kitchen", shiftId)
}

/**
 * Mengambil order aktif yang memiliki item dengan station bar.
 */
export async function getBarOrdersAction(shiftId?: string) {
  return getOrdersByStation("bar", shiftId)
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

    // Otorisasi station: dapur hanya item kitchen, bar hanya item bar
    if (session.module === "bar" && !isBarItem(item)) {
      return { success: false, message: "Item ini bukan pesanan bar." }
    }
    if (session.module === "kitchen" && isBarItem(item)) {
      return { success: false, message: "Item ini adalah pesanan bar, bukan dapur." }
    }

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

/** Waitress mengambil satu porsi dari item yang sudah siap disajikan. */
export async function serveReadyOrderItemAction(orderId: string, itemId: string) {
  try {
    const session = await getStaffSession()
    if (!session) return { success: false, message: "Sesi tidak valid." }
    if (session.module !== "waitress") {
      return { success: false, message: "Hanya waitress yang dapat mengambil pesanan." }
    }

    await connectToDatabase()
    const { branchId, accountId } = session
    const eligibleOrderStatuses = ["active", "partially_paid", "completed"]
    const order = await Order.findOne({
      _id: orderId,
      accountId,
      branchId,
      status: { $in: eligibleOrderStatuses },
    }).lean()
    if (!order) return { success: false, message: "Order tidak ditemukan." }

    const item = order.items.find((entry: any) => entry._id.toString() === itemId)
    if (!item || item.status !== "ready") {
      return { success: false, message: "Item tidak tersedia untuk diambil." }
    }

    const servedQuantity = item.servedQuantity ?? 0
    if (servedQuantity >= item.quantity) {
      return { success: false, message: "Semua porsi item ini sudah diambil." }
    }

    // Kondisi pada array mencegah dua perangkat mengambil porsi terakhir bersamaan.
    const itemSelector: any = { _id: itemId, status: "ready" }
    if (servedQuantity === 0) {
      itemSelector.$or = [
        { servedQuantity: 0 },
        { servedQuantity: { $exists: false } },
      ]
    } else {
      itemSelector.servedQuantity = servedQuantity
    }

    const isLastPortion = servedQuantity + 1 >= item.quantity
    const update: any = { $inc: { "items.$.servedQuantity": 1 } }
    if (isLastPortion) {
      update.$set = {
        "items.$.status": "served",
        "items.$.servedAt": new Date(),
      }
    }

    const updatedOrder = await Order.findOneAndUpdate(
      {
        _id: orderId,
        accountId,
        branchId,
        status: { $in: eligibleOrderStatuses },
        items: { $elemMatch: itemSelector },
      },
      update,
      { new: true }
    )

    if (!updatedOrder) {
      return { success: false, message: "Status pesanan berubah. Muat ulang lalu coba lagi." }
    }

    return { success: true }
  } catch (error: any) {
    return { success: false, message: error.message || "Gagal mengambil pesanan." }
  }
}
