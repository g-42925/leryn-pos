"use server"

import { connectToDatabase } from "@/lib/mongodb"
import Table from "@/model/table"
import Branch from "@/model/branch"
import Menu from "@/model/menu"
import {
  additionalRequirementsFromItems,
  deductAdditionalRequirements,
  loadAdditionalOptions,
  restoreAdditionalRequirements,
} from "@/lib/additional-options"
import MenuCategory from "@/model/menu-category"
import Order from "@/model/order"
import Shift from "@/model/shift"
import TableArea from "@/model/table-area"
import { priceOrderInput } from "@/lib/order-pricing"
import { menuAllowsOrderType } from "@/lib/menu-order-types"

export interface SelfOrderMenuItem {
  id: string
  name: string
  price: number
  categoryId: string
  categoryName: string
  isAvailable: boolean
  additionals: {
    name: string
    price: number
    availableQty: number
    usageUnit: string
    stockUnit: string
    conversionValue: number
  }[]
}

export async function getSelfOrderMenuAction(token: string) {
  try {
    if (!token || token.length < 16) {
      return { success: false as const, message: "Token meja tidak valid." }
    }
    await connectToDatabase()

    const table = await Table.findOne({ qrToken: token }).lean()
    if (!table) {
      return { success: false as const, message: "QR meja tidak dikenali." }
    }

    const [branch, area, shift, menus, categories] = await Promise.all([
      Branch.findById(table.branchId).lean() as any,
      TableArea.findById(table.tableAreaId).lean() as any,
      Shift.findOne({ accountId: table.accountId, branchId: table.branchId, status: "open" }).lean() as any,
      Menu.find({ accountId: table.accountId, branchId: table.branchId }).lean() as unknown as any[],
      MenuCategory.find({ accountId: table.accountId, branchId: table.branchId }).lean() as unknown as any[],
    ])

    const categoryName = new Map(categories.map((c) => [String(c._id), c.name]))
    const additionalOptions = (await loadAdditionalOptions(String(table.accountId), String(table.branchId))).map((a) => ({
      name: a.name,
      price: a.price,
      availableQty: a.availableQty,
      usageUnit: a.usageUnit,
      stockUnit: a.stockUnit,
      conversionValue: a.conversionValue,
    }))
    const items: SelfOrderMenuItem[] = menus.filter((m) => menuAllowsOrderType(m, "dine-in")).map((m) => ({
      id: String(m._id),
      name: m.name,
      price: m.price,
      categoryId: String(m.categoryId),
      categoryName: categoryName.get(String(m.categoryId)) ?? "Lainnya",
      isAvailable: m.isAvailable !== false,
      additionals: additionalOptions,
    }))

    return {
      success: true as const,
      data: {
        tableName: table.name,
        areaName: area?.name ?? "",
        branchName: branch?.name ?? "",
        shiftOpen: Boolean(shift),
        items,
      },
    }
  } catch (error: unknown) {
    return { success: false as const, message: (error as Error).message }
  }
}

export async function submitSelfOrderAction(
  token: string,
  payload: {
    customerName?: string
    customerPhone?: string
    notes?: string
    items: { menuId: string; quantity: number; notes?: string; additionals?: (string | { name: string; quantity?: number })[] }[]
  }
) {
  try {
    if (!token || token.length < 16) {
      return { success: false as const, message: "Token meja tidak valid." }
    }
    const items = Array.isArray(payload.items) ? payload.items : []
    if (items.length === 0) {
      return { success: false as const, message: "Pilih minimal satu menu." }
    }
    if (items.length > 40) {
      return { success: false as const, message: "Terlalu banyak item dalam satu pesanan." }
    }

    await connectToDatabase()

    const table = await Table.findOne({ qrToken: token }).lean() as any
    if (!table) {
      return { success: false as const, message: "QR meja tidak dikenali." }
    }

    // Batasi spam: maksimal 5 pesanan self-order dari meja yang sama per 5 menit
    const recentCount = await Order.countDocuments({
      accountId: table.accountId,
      branchId: table.branchId,
      tableId: String(table._id),
      source: "self_order",
      createdAt: { $gte: new Date(Date.now() - 5 * 60 * 1000) },
    })
    if (recentCount >= 5) {
      return {
        success: false as const,
        message: "Terlalu banyak pesanan dari meja ini. Panggil pelayan untuk memesan.",
      }
    }

    const activeShift = await Shift.findOne({
      accountId: table.accountId,
      branchId: table.branchId,
      status: "open",
    })
    if (!activeShift) {
      return {
        success: false as const,
        message: "Restoran belum menerima pesanan. Silakan panggil pelayan.",
      }
    }

    const priced = await priceOrderInput({
      accountId: table.accountId,
      branchId: String(table.branchId),
      items: items.map((item) => ({
        menuId: item.menuId,
        quantity: item.quantity,
        notes: item.notes,
        additionals: (item.additionals || []).map((add) => {
          const name = typeof add === "string" ? add : add?.name
          const rawQty = typeof add === "string" ? 1 : Math.floor(Number(add?.quantity ?? 1))
          const quantity = Number.isFinite(rawQty) ? Math.min(99, Math.max(1, rawQty)) : 1
          return { name: String(name ?? "").slice(0, 60), quantity }
        }),
        seat: 1,
      })),
      orderType: "dine-in",
    })

    const updatedShift = await Shift.findOneAndUpdate(
      { _id: activeShift._id, status: "open" },
      { $inc: { orderCounter: 1 } },
      { new: true }
    )
    const orderNumber = (updatedShift?.orderCounter || 0).toString().padStart(3, "0")

    const additionalRequirements = additionalRequirementsFromItems(priced.items)
    const additionalResult = await deductAdditionalRequirements(
      String(table.accountId),
      String(table.branchId),
      additionalRequirements
    )
    if (!additionalResult.success) {
      return { success: false as const, message: additionalResult.message }
    }

    let order: any
    try {
      order = await Order.create({
        accountId: table.accountId,
        branchId: table.branchId,
        staffId: "",
        tableId: String(table._id),
        tableName: table.name,
        tableAreaId: String(table.tableAreaId || ""),
        pax: 1,
        orderType: "dine-in",
        source: "self_order",
        customerName: String(payload.customerName || "").slice(0, 80),
        customerPhone: String(payload.customerPhone || "").slice(0, 30),
        notes: String(payload.notes || "").slice(0, 300),
        items: priced.items,
        subtotal: priced.subtotal,
        totalDiscountAmount: priced.totalDiscountAmount,
        taxes: priced.taxes,
        serviceCharges: priced.serviceCharges,
        appliedPromotions: priced.appliedPromotions,
        totalAmount: priced.totalAmount,
        shiftId: String(activeShift._id),
        orderNumber,
        status: "active",
      })
    } catch (createError) {
      await restoreAdditionalRequirements(String(table.accountId), String(table.branchId), additionalRequirements)
      throw createError
    }

    if (table.status !== "occupied") {
      await Table.updateOne({ _id: table._id }, { $set: { status: "occupied" } })
    }

    // Kirim tiket dapur/bar otomatis bila printer dikonfigurasi (tidak memblokir pelanggan)
    try {
      const { printOrderTickets } = await import("@/lib/printer")
      const branch = await Branch.findById(table.branchId).lean<any>()
      await printOrderTickets({
        order,
        accountId: table.accountId,
        branchId: String(table.branchId),
        branchName: branch?.name,
        stations: ["kitchen", "bar"],
      })
    } catch (printError) {
      console.error("[SelfOrder] auto-print gagal:", (printError as Error).message)
    }

    return {
      success: true as const,
      data: {
        orderId: String(order._id),
        orderNumber,
        totalAmount: priced.totalAmount,
      },
    }
  } catch (error: unknown) {
    return { success: false as const, message: (error as Error).message }
  }
}
