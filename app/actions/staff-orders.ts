"use server"

import { connectToDatabase } from "@/lib/mongodb"
import Order from "@/model/order"
import Menu from "@/model/menu"
import Recipe from "@/model/recipe"
import { inventoryItem } from "@/model/inventory-item"
import Table from "@/model/table"

export async function getOrdersAction(accountId: string, branchId: string, status: string) {
  try {
    await connectToDatabase()

    // Support fetching active + partially_paid in one call
    const statusQuery =
      status === "active"
        ? { $in: ["active", "partially_paid"] }
        : status

    const orders = await Order.find({ accountId, branchId, status: statusQuery })
      .sort({ createdAt: -1 })
      .lean()
      
    return { success: true, data: JSON.parse(JSON.stringify(orders)) }
  } catch (error: any) {
    return { success: false, message: error.message, data: [] }
  }
}

export async function createDraftOrderAction(data: {
  accountId: string;
  branchId: string;
  staffId: string;
  tableId: string;
  tableName: string;
  tableAreaId: string;
  items: any[];
  totalAmount: number;
  pax: number;
}) {
  try {
    await connectToDatabase()
    const newOrder = await Order.create({
      ...data,
      orderType: "dine-in",
      status: "draft"
    })
    return { success: true, data: JSON.parse(JSON.stringify(newOrder)) }
  } catch (error: any) {
    return { success: false, message: error.message }
  }
}

export async function activateOrderAction(orderId: string, accountId: string, branchId: string) {
  try {
    await connectToDatabase()
    
    // 1. Ambil order
    const order = await Order.findOne({ _id: orderId, accountId, branchId, status: "draft" })
    if (!order) {
      return { success: false, message: "Pesanan draft tidak ditemukan atau sudah aktif." }
    }

    // 2. Kumpulkan kebutuhan stok bahan baku (inventory requirements)
    const inventoryRequirements: Record<string, number> = {}

    for (const item of order.items) {
      const menu = await Menu.findOne({ _id: item.menuId, accountId, branchId }).lean()
      if (!menu) continue
      
      const recipe = await Recipe.findOne({ _id: menu.recipeId, accountId, branchId }).lean()
      if (!recipe) continue
      
      for (const ingredient of recipe.ingredients) {
        const invId = ingredient.inventoryItemId.toString()
        const qtyNeeded = ingredient.quantity * item.quantity
        inventoryRequirements[invId] = (inventoryRequirements[invId] || 0) + qtyNeeded
      }
    }

    // 3. Validasi stok semua bahan baku
    for (const [invId, totalQtyNeeded] of Object.entries(inventoryRequirements)) {
      const item = await inventoryItem.findOne({ _id: invId, accountId, branchId })
      if (!item) {
        return { success: false, message: `Bahan baku dengan ID ${invId} tidak ditemukan.` }
      }
      if (item.usageQty < totalQtyNeeded) {
        return { success: false, message: `Stok bahan baku '${item.name}' tidak mencukupi. (Butuh: ${totalQtyNeeded}, Tersedia: ${item.usageQty})` }
      }
    }

    // 4. Potong stok (karena validasi di atas sudah lulus, kita bisa update dengan aman)
    for (const [invId, totalQtyNeeded] of Object.entries(inventoryRequirements)) {
      const item = await inventoryItem.findOne({ _id: invId, accountId, branchId })
      item.usageQty -= totalQtyNeeded
      item.stockQty = item.usageQty / item.conversionValue
      await item.save()
    }

    // 5. Inisialisasi seatPayments jika belum ada
    if (order.seatPayments.length === 0 && order.pax > 0) {
      const seatNos = [...new Set(order.items.map((i: any) => i.seat || 1))] as number[]
      order.seatPayments = seatNos.map((seatNo: number) => {
        const seatItems = order.items.filter((i: any) => (i.seat || 1) === seatNo)
        const subtotal = seatItems.reduce((acc: number, i: any) => {
          const additionalsTotal = (i.additionals || []).reduce((a: number, x: any) => a + x.price, 0)
          return acc + (i.price + additionalsTotal) * i.quantity
        }, 0)
        return { seatNo, subtotal, status: "unpaid", midtransOrderId: "", paidAt: null }
      })
    }

    // 6. Ubah status order menjadi active
    order.status = "active"
    order.paymentStatus = "unpaid"
    await order.save()

    return { success: true, message: "Pesanan berhasil diaktifkan dan stok telah dipotong." }
  } catch (error: any) {
    return { success: false, message: error.message }
  }
}

/**
 * Inisialisasi seatPayments untuk order yang sudah active tapi belum punya seatPayments
 */
export async function initializeSeatPaymentsAction(orderId: string) {
  try {
    await connectToDatabase()
    const order = await Order.findById(orderId)
    if (!order) return { success: false, message: "Order tidak ditemukan" }

    if (order.seatPayments.length > 0) {
      return { success: true, data: JSON.parse(JSON.stringify(order.seatPayments)) }
    }

    const seatNos: number[] = [...new Set<number>(order.items.map((i: any) => i.seat || 1))]
    order.seatPayments = seatNos.map((seatNo: number) => {
      const seatItems = order.items.filter((i: any) => (i.seat || 1) === seatNo)
      const subtotal = seatItems.reduce((acc: number, i: any) => {
        const additionalsTotal = (i.additionals || []).reduce((a: number, x: any) => a + x.price, 0)
        return acc + (i.price + additionalsTotal) * i.quantity
      }, 0)
      return { seatNo, subtotal, status: "unpaid", midtransOrderId: "", paidAt: null }
    })
    await order.save()

    return { success: true, data: JSON.parse(JSON.stringify(order.seatPayments)) }
  } catch (error: any) {
    return { success: false, message: error.message }
  }
}

/**
 * Simpan midtransOrderId ke seatPayment sebelum pembayaran dimulai
 */
export async function recordMidtransOrderIdAction(
  orderId: string,
  mode: "all" | "split",
  midtransOrderId: string,
  seatNos?: number[]
) {
  try {
    await connectToDatabase()
    const order = await Order.findById(orderId)
    if (!order) return { success: false, message: "Order tidak ditemukan" }

    if (mode === "all") {
      order.seatPayments.forEach((sp: any) => {
        sp.midtransOrderId = midtransOrderId
      })
    } else if (mode === "split" && seatNos) {
      order.seatPayments.forEach((sp: any) => {
        if (seatNos.includes(sp.seatNo)) {
          sp.midtransOrderId = midtransOrderId
        }
      })
    }

    await order.save()
    return { success: true }
  } catch (error: any) {
    return { success: false, message: error.message }
  }
}
