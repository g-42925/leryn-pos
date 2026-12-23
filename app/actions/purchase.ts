"use server"

import { connectToDatabase } from "@/lib/mongodb"
import PurchaseItem from "@/model/purchase-item"
import Purchase from "@/model/purchase"
import StockUnit from "@/model/stock-unit"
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

export async function getStockUnitsAction(accountId: string) {
  try {
    const scope = await guardRead(accountId)
    if (!scope) return { success: false, message: UNAUTHORIZED.message, data: [] }
    await connectToDatabase()
    const rows = await StockUnit.find({ accountId: scope }).sort({ stockUnit: 1 }).lean()
    return { success: true, data: JSON.parse(JSON.stringify(rows)) }
  } catch (error: unknown) {
    return { success: false, message: (error as Error).message, data: [] }
  }
}

export async function createStockUnitAction(
  accountId: string,
  payload: {
    stockUnit: string
    usageUnit?: string
    conversionValue?: number
    isContinuousWeight: boolean
  }
) {
  try {
    const scope = await guardSuperadmin(accountId)
    if (!scope) return UNAUTHORIZED
    accountId = scope

    const stockUnit = (payload.stockUnit || "").trim().toUpperCase()
    if (!stockUnit) return { success: false, message: "Satuan stok wajib diisi." }

    let usageUnit = stockUnit
    let conversionValue = 1
    if (payload.isContinuousWeight) {
      usageUnit = (payload.usageUnit || "").trim().toUpperCase()
      conversionValue = Number(payload.conversionValue)
      if (!usageUnit) return { success: false, message: "Satuan pakai wajib diisi." }
      if (!Number.isFinite(conversionValue) || conversionValue < 1) {
        return { success: false, message: "Nilai konversi harus minimal 1." }
      }
    }

    if (PREDEFINED_CONVERSIONS[stockUnit]) {
      return { success: false, message: `Satuan ${stockUnit} sudah tersedia di daftar bawaan.` }
    }

    await connectToDatabase()
    const duplicate = await StockUnit.findOne({ accountId, stockUnit, usageUnit }).lean()
    if (duplicate) return { success: false, message: "Satuan stok tersebut sudah ada." }

    const created = await StockUnit.create({
      accountId,
      stockUnit,
      usageUnit,
      conversionValue,
      isContinuousWeight: !!payload.isContinuousWeight,
    })
    return { success: true, data: JSON.parse(JSON.stringify(created)) }
  } catch (error: unknown) {
    return { success: false, message: (error as Error).message }
  }
}

async function resolveItemUnit(
  accountId: string,
  payload: { stockUnit?: string; stockUnitId?: string; isContinuousWeight?: boolean }
): Promise<{ error?: string; unit?: { stockUnitId: string | null; stockUnit: string; usageUnit: string; conversionValue: number; isContinuousWeight: boolean } }> {
  if (payload.stockUnitId) {
    const custom = await StockUnit.findOne({ _id: payload.stockUnitId, accountId }).lean()
    if (!custom) return { error: "Satuan stok tidak ditemukan." }
    return {
      unit: {
        stockUnitId: String(custom._id),
        stockUnit: custom.stockUnit,
        usageUnit: custom.usageUnit,
        conversionValue: custom.conversionValue,
        isContinuousWeight: !!custom.isContinuousWeight,
      },
    }
  }

  const stockUnit = (payload.stockUnit || "").trim().toUpperCase()
  if (!stockUnit) return { error: "Satuan stok wajib diisi." }
  let usageUnit = stockUnit
  let conversionValue = 1
  if (payload.isContinuousWeight) {
    const conv = PREDEFINED_CONVERSIONS[stockUnit]
    if (!conv) {
      return { error: "Satuan continuous weight harus salah satu dari KG, L, atau M, atau buat satuan baru." }
    }
    usageUnit = conv.usageUnit
    conversionValue = conv.factor
  }
  return { unit: { stockUnitId: null, stockUnit, usageUnit, conversionValue, isContinuousWeight: !!payload.isContinuousWeight } }
}

export async function createPurchaseItemAction(
  accountId: string,
  payload: {
    name: string
    stockUnit: string
    stockUnitId?: string
    isContinuousWeight: boolean
    hasExpiry: boolean
  }
) {
  try {
    const scope = await guardSuperadmin(accountId)
    if (!scope) return UNAUTHORIZED
    accountId = scope

    const name = (payload.name || "").trim()
    if (!name) return { success: false, message: "Nama item wajib diisi." }

    await connectToDatabase()
    const resolved = await resolveItemUnit(accountId, payload)
    if (!resolved.unit) return { success: false, message: resolved.error || "Satuan stok tidak valid." }
    const { stockUnitId, stockUnit, usageUnit, conversionValue, isContinuousWeight } = resolved.unit

    const exists = await PurchaseItem.findOne({ accountId, name }).lean()
    if (exists) return { success: false, message: "Nama item purchase sudah digunakan." }

    const created = await PurchaseItem.create({
      accountId,
      name,
      stockUnitId,
      stockUnit,
      usageUnit,
      conversionValue,
      isContinuousWeight,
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
      details: { name, stockUnit, usageUnit, conversionValue, isContinuousWeight },
    })

    return { success: true, data: JSON.parse(JSON.stringify(created)) }
  } catch (error: unknown) {
    return { success: false, message: (error as Error).message }
  }
}

export async function updatePurchaseItemAction(
  accountId: string,
  purchaseItemId: string,
  payload: {
    name: string
    stockUnit: string
    stockUnitId?: string
    isContinuousWeight: boolean
    hasExpiry: boolean
  }
) {
  try {
    const scope = await guardSuperadmin(accountId)
    if (!scope) return UNAUTHORIZED
    accountId = scope

    const name = (payload.name || "").trim()
    if (!name) return { success: false, message: "Nama item wajib diisi." }

    await connectToDatabase()
    const resolved = await resolveItemUnit(accountId, payload)
    if (!resolved.unit) return { success: false, message: resolved.error || "Satuan stok tidak valid." }
    const { stockUnitId, stockUnit, usageUnit, conversionValue, isContinuousWeight } = resolved.unit

    const item = await PurchaseItem.findOne({ _id: purchaseItemId, accountId, isActive: true })
    if (!item) return { success: false, message: "Item purchase tidak ditemukan." }

    const duplicate = await PurchaseItem.findOne({ accountId, name, _id: { $ne: item._id } }).lean()
    if (duplicate) return { success: false, message: "Nama item purchase sudah digunakan." }

    const unitChanged =
      item.stockUnit !== stockUnit ||
      item.usageUnit !== usageUnit ||
      item.conversionValue !== conversionValue ||
      !!item.isContinuousWeight !== isContinuousWeight

    if (unitChanged) {
      const hasHistory = await Purchase.exists({ accountId, purchaseItemId: item._id })
      const hasBranchItem = await inventoryItem.exists({ accountId, purchaseItemId: item._id })
      if ((item.centralUsageQty || 0) > 0 || hasHistory || hasBranchItem) {
        return {
          success: false,
          message: "Satuan tidak bisa diubah karena item sudah memiliki riwayat pembelian atau stok.",
        }
      }
    }

    item.name = name
    item.stockUnitId = stockUnitId
    item.stockUnit = stockUnit
    item.usageUnit = usageUnit
    item.conversionValue = conversionValue
    item.isContinuousWeight = isContinuousWeight
    item.hasExpiry = payload.hasExpiry !== false
    await item.save()

    await inventoryItem.updateMany(
      { accountId, purchaseItemId: item._id },
      { $set: { name, stockUnit, usageUnit } }
    )

    const session = await resolveAdminScope(accountId)
    await logAudit({
      accountId,
      actorType: "admin",
      actorId: session?.sub,
      action: "purchase_item.updated",
      entity: "purchase_item",
      entityId: String(item._id),
      details: { name, stockUnit, usageUnit, conversionValue, isContinuousWeight, hasExpiry: item.hasExpiry },
    })

    return { success: true, data: JSON.parse(JSON.stringify(item)) }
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

export async function updatePurchaseRecordAction(
  accountId: string,
  purchaseId: string,
  payload: {
    quantity: number
    unitPrice: number
    supplier?: string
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
    const purchase = await Purchase.findOne({ _id: purchaseId, accountId })
    if (!purchase) return { success: false, message: "Catatan pembelian tidak ditemukan." }
    const latest = await Purchase.findOne({ accountId, purchaseItemId: purchase.purchaseItemId })
      .sort({ createdAt: -1, _id: -1 })
      .select("_id")
      .lean()
    if (!latest || String((latest as any)._id) !== String(purchase._id)) {
      return { success: false, message: "Hanya catatan pembelian terakhir untuk item ini yang boleh diedit." }
    }
    const item = await PurchaseItem.findOne({ _id: purchase.purchaseItemId, accountId })
    if (!item) return { success: false, message: "Item purchase tidak ditemukan." }

    const qtyError = validatePurchaseQuantity(quantity, item.isContinuousWeight)
    if (qtyError) return { success: false, message: qtyError }
    if (!Number.isFinite(unitPrice) || unitPrice < 0) return { success: false, message: "Harga satuan tidak valid." }

    const purchaseDate = payload.purchaseDate ? new Date(payload.purchaseDate) : purchase.purchaseDate
    if (Number.isNaN(new Date(purchaseDate).getTime())) return { success: false, message: "Tanggal pembelian tidak valid." }
    let expirationDate: Date | null = null
    if (payload.expirationDate) {
      expirationDate = new Date(payload.expirationDate)
      if (Number.isNaN(expirationDate.getTime())) return { success: false, message: "Tanggal kadaluarsa tidak valid." }
    }

    const usageQty = item.isContinuousWeight ? quantity * item.conversionValue : quantity
    const costPerUsageUnit = item.isContinuousWeight ? unitPrice / item.conversionValue : unitPrice
    const totalCost = quantity * unitPrice

    const others = await Purchase.find({
      accountId,
      purchaseItemId: item._id,
      _id: { $ne: purchase._id },
    }).lean()
    let otherUsageQty = 0
    let otherCost = 0
    for (const row of others as any[]) {
      otherUsageQty += Number(row.usageQty) || 0
      otherCost += (Number(row.usageQty) || 0) * (Number(row.costPerUsageUnit) || 0)
    }
    const previousAverageCost = otherUsageQty > 0 ? otherCost / otherUsageQty : 0
    const totalUsageQty = otherUsageQty + usageQty
    const newAverageCost = totalUsageQty > 0 ? (otherCost + usageQty * costPerUsageUnit) / totalUsageQty : costPerUsageUnit

    const oldUsageQty = Number(purchase.usageQty) || 0
    const newCentralUsageQty = Math.max(0, (Number(item.centralUsageQty) || 0) - oldUsageQty + usageQty)

    purchase.quantity = quantity
    purchase.stockUnit = item.stockUnit
    purchase.usageQty = usageQty
    purchase.unitPrice = unitPrice
    purchase.costPerUsageUnit = costPerUsageUnit
    purchase.totalCost = totalCost
    purchase.purchaseDate = purchaseDate
    purchase.supplier = (payload.supplier ?? purchase.supplier ?? "").trim()
    purchase.expirationDate = expirationDate
    purchase.notes = payload.notes ?? purchase.notes ?? ""
    purchase.previousAverageCost = previousAverageCost
    purchase.newAverageCost = newAverageCost
    await purchase.save()

    item.centralUsageQty = newCentralUsageQty
    item.centralStockQty = newCentralUsageQty / item.conversionValue
    item.averageCostPerUsageUnit = newAverageCost
    await item.save()

    await inventoryItem.updateMany(
      { accountId, purchaseItemId: item._id },
      { $set: { costPerUsageUnit: newAverageCost } }
    )

    const session = await resolveAdminScope(accountId)
    await logAudit({
      accountId,
      actorType: "admin",
      actorId: session?.sub,
      action: "purchase.updated",
      entity: "purchase",
      entityId: String(purchase._id),
      details: {
        itemName: item.name,
        quantity,
        unitPrice,
        totalCost,
        previousAverageCost,
        newAverageCost,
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
    const rows = (await Purchase.find(filter).sort({ purchaseDate: -1, createdAt: -1 }).limit(200).lean()) as any[]
    const latestIds = new Map<string, string>()
    rows.forEach((row) => {
      const itemKey = String(row.purchaseItemId)
      const prevId = latestIds.get(itemKey)
      if (!prevId) {
        latestIds.set(itemKey, String(row._id))
        return
      }
      const prev = rows.find((r) => String(r._id) === prevId)
      const rowTime = new Date(row.createdAt || 0).getTime()
      const prevTime = new Date(prev?.createdAt || 0).getTime()
      if (rowTime > prevTime || (rowTime === prevTime && String(row._id) > prevId)) {
        latestIds.set(itemKey, String(row._id))
      }
    })
    const data = rows.map((row) => ({
      ...row,
      isLatest: latestIds.get(String(row.purchaseItemId)) === String(row._id),
    }))
    return { success: true, data: JSON.parse(JSON.stringify(data)) }
  } catch (error: unknown) {
    return { success: false, message: (error as Error).message, data: [] }
  }
}
