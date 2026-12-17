"use server"

import { connectToDatabase } from "@/lib/mongodb"
import PurchaseItem from "@/model/purchase-item"
import Purchase from "@/model/purchase"
import { inventoryItem } from "@/model/inventory-item"
import { guardRead, guardSuperadmin, UNAUTHORIZED } from "@/lib/action-guard"
import { resolveAdminScope } from "@/lib/auth"
import { PREDEFINED_CONVERSIONS } from "@/lib/unit-conversions"
import { computePurchaseCost, validatePurchaseQuantity } from "@/lib/purchase-cost"
import { logAudit } from "@/lib/audit"

export async function getPurchaseItemsAction(accountId: string) {
  try {
    const scope = await guardRead(accountId)
    if (!scope) return { success: false, message: UNAUTHORIZED.message, data: [] }
    await connectToDatabase()
    const rows = await PurchaseItem.find({ accountId: scope, isActive: true }).sort({ name: 1 }).lean()
    return { success: true, data: JSON.parse(JSON.stringify(rows)) }
  } catch (error: unknown) {
    return { success: false, message: (error as Error).message, data: [] }
  }
}

export async function createPurchaseItemAction(
  accountId: string,
  payload: {
    name: string
    stockUnit: string
    isContinuousWeight: boolean
    hasExpiry: boolean
  }
) {
  try {
    const scope = await guardSuperadmin(accountId)
    if (!scope) return UNAUTHORIZED
    accountId = scope

    const name = (payload.name || "").trim()
    const stockUnit = (payload.stockUnit || "").trim().toUpperCase()
    if (!name) return { success: false, message: "Nama item wajib diisi." }

    let usageUnit = stockUnit
    let conversionValue = 1
    if (payload.isContinuousWeight) {
      const conv = PREDEFINED_CONVERSIONS[stockUnit]
      if (!conv) {
        return { success: false, message: "Satuan continuous weight harus salah satu dari KG, L, atau M." }
      }
      usageUnit = conv.usageUnit
      conversionValue = conv.factor
    }

    await connectToDatabase()

    const exists = await PurchaseItem.findOne({ accountId, name }).lean()
    if (exists) return { success: false, message: "Nama item purchase sudah digunakan." }

    const created = await PurchaseItem.create({
      accountId,
      name,
      stockUnit,
      usageUnit,
      conversionValue,
      isContinuousWeight: !!payload.isContinuousWeight,
      hasExpiry: payload.hasExpiry !== false,
      averageCostPerUsageUnit: 0,
      centralUsageQty: 0,
      centralStockQty: 0,
    })

    const session = await resolveAdminScope(accountId)
    await logAudit({
      accountId,
      actorType: "admin",
      actorId: session?.sub,
      action: "purchase_item.created",
      entity: "purchase_item",
      entityId: String(created._id),
      details: { name, stockUnit, usageUnit, conversionValue, isContinuousWeight: !!payload.isContinuousWeight },
    })

    return { success: true, data: JSON.parse(JSON.stringify(created)) }
  } catch (error: unknown) {
    return { success: false, message: (error as Error).message }
  }
}

export async function recordPurchaseAction(
  accountId: string,
  payload: {
    purchaseItemId: string
    quantity: number
    unitPrice: number
    supplier?: string
    invoiceNumber?: string
    purchaseDate?: string
    expirationDate?: string
    notes?: string
  }
) {
  try {
    const scope = await guardSuperadmin(accountId)
    if (!scope) return UNAUTHORIZED
    accountId = scope

    const quantity = Number(payload.quantity)
    const unitPrice = Number(payload.unitPrice)

    await connectToDatabase()
    const item = await PurchaseItem.findOne({ _id: payload.purchaseItemId, accountId, isActive: true })
    if (!item) return { success: false, message: "Item purchase tidak ditemukan." }

    const qtyError = validatePurchaseQuantity(quantity, item.isContinuousWeight)
    if (qtyError) return { success: false, message: qtyError }

    const previousAverageCost = item.averageCostPerUsageUnit || 0
    const cost = computePurchaseCost({
      quantity,
      unitPrice,
      conversionValue: item.conversionValue,
      previousUsageQty: item.centralUsageQty || 0,
      previousAverageCost,
      isContinuousWeight: item.isContinuousWeight,
    })

    const purchaseDate = payload.purchaseDate ? new Date(payload.purchaseDate) : new Date()
    if (Number.isNaN(purchaseDate.getTime())) return { success: false, message: "Tanggal pembelian tidak valid." }
    let expirationDate: Date | null = null
    if (payload.expirationDate) {
      expirationDate = new Date(payload.expirationDate)
      if (Number.isNaN(expirationDate.getTime())) return { success: false, message: "Tanggal kadaluarsa tidak valid." }
    }

    const session = await resolveAdminScope(accountId)
    const purchase = await Purchase.create({
      accountId,
      purchaseItemId: item._id,
      itemName: item.name,
      purchaseDate,
      supplier: (payload.supplier || "").trim(),
      invoiceNumber: (payload.invoiceNumber || "").trim(),
      quantity,
      stockUnit: item.stockUnit,
      usageQty: cost.usageQty,
      unitPrice,
      costPerUsageUnit: cost.costPerUsageUnit,
      totalCost: cost.totalCost,
      expirationDate,
      notes: payload.notes || "",
      previousAverageCost,
      newAverageCost: cost.newAverageCost,
      createdBy: session?.sub || "",
    })

    item.centralUsageQty = cost.newUsageQty
    item.centralStockQty = cost.newUsageQty / item.conversionValue
    item.averageCostPerUsageUnit = cost.newAverageCost
    item.lastPurchaseAt = purchaseDate
    await item.save()

    // Harga pokok cabang mengikuti harga pokok rata-rata pusat.
    await inventoryItem.updateMany(
      { accountId, purchaseItemId: item._id },
      { $set: { costPerUsageUnit: cost.newAverageCost } }
    )

    await logAudit({
      accountId,
      actorType: "admin",
      actorId: session?.sub,
      action: "purchase.recorded",
      entity: "purchase",
      entityId: String(purchase._id),
      details: {
        itemName: item.name,
        quantity,
        unitPrice,
        totalCost: cost.totalCost,
        previousAverageCost,
        newAverageCost: cost.newAverageCost,
      },
    })

    return {
      success: true,
      data: {
        purchase: JSON.parse(JSON.stringify(purchase)),
        item: JSON.parse(JSON.stringify(item)),
      },
    }
  } catch (error: unknown) {
    return { success: false, message: (error as Error).message }
  }
}

export async function listPurchasesAction(accountId: string, purchaseItemId?: string) {
  try {
    const scope = await guardSuperadmin(accountId)
    if (!scope) return { success: false, message: UNAUTHORIZED.message, data: [] }
    await connectToDatabase()
    const filter: Record<string, unknown> = { accountId: scope }
    if (purchaseItemId) filter.purchaseItemId = purchaseItemId
    const rows = await Purchase.find(filter).sort({ purchaseDate: -1, createdAt: -1 }).limit(200).lean()
    return { success: true, data: JSON.parse(JSON.stringify(rows)) }
  } catch (error: unknown) {
    return { success: false, message: (error as Error).message, data: [] }
  }
}
