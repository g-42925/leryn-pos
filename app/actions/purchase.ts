"use server"

import { Types } from "mongoose"
import { connectToDatabase } from "@/lib/mongodb"
import PurchaseItem from "@/model/purchase-item"
import Purchase from "@/model/purchase"
import CentralPurchaseOrder from "@/model/central-purchase-order"
import StockUnit from "@/model/stock-unit"
import { inventoryItem } from "@/model/inventory-item"
import { guardRead, guardSuperadmin, UNAUTHORIZED } from "@/lib/action-guard"
import { resolveAdminScope } from "@/lib/auth"
import { PREDEFINED_CONVERSIONS } from "@/lib/unit-conversions"
import { validatePurchaseQuantity } from "@/lib/purchase-cost"
import { logAudit } from "@/lib/audit"
import { generatePoNumber } from "@/lib/po-number"
import { formatReceiptBatchNumber } from "@/lib/receipt-batch-number"
import CentralStockBatch from "@/model/central-stock-batch"
import { getPurchaseReceivedQuantity } from "@/lib/purchase-receiving"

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
    if (!Number.isFinite(unitPrice) || unitPrice < 0) {
      return { success: false, message: "Harga satuan tidak valid." }
    }

    const purchaseDate = payload.purchaseDate ? new Date(payload.purchaseDate) : new Date()
    if (Number.isNaN(purchaseDate.getTime())) return { success: false, message: "Tanggal pembelian tidak valid." }
    let expirationDate: Date | null = null
    if (payload.expirationDate) {
      expirationDate = new Date(payload.expirationDate)
      if (Number.isNaN(expirationDate.getTime())) return { success: false, message: "Tanggal kadaluarsa tidak valid." }
    }

    const session = await resolveAdminScope(accountId)
    const costPerUsageUnit = item.isContinuousWeight ? unitPrice / item.conversionValue : unitPrice
    let purchase: any = null
    let poNumber = await generatePoNumber(Purchase, scope, purchaseDate, "purchaseDate")
    let nextSequence = Number(poNumber.slice(-3)) || 1

    for (let attempt = 0; attempt < 10; attempt++) {
      poNumber = await generatePoNumber(Purchase, scope, purchaseDate, "purchaseDate")
      if (attempt > 0) {
        nextSequence++
        poNumber = `${poNumber.slice(0, -3)}${String(nextSequence).padStart(3, "0")}`
      }
      try {
        purchase = await Purchase.create({
          accountId,
          poNumber,
          purchaseItemId: item._id,
          itemName: item.name,
          hasExpiry: item.hasExpiry !== false,
          purchaseDate,
          supplier: (payload.supplier || "").trim(),
          quantity,
          receivedQuantity: 0,
          stockUnit: item.stockUnit,
          usageQty: 0,
          unitPrice,
          costPerUsageUnit,
          totalCost: quantity * unitPrice,
          expirationDate,
          notes: payload.notes || "",
          previousAverageCost: 0,
          newAverageCost: 0,
          receipts: [],
          createdBy: session?.sub || "",
        })
        break
      } catch (error: any) {
        if (error?.code !== 11000) throw error
        nextSequence++
      }
    }

    if (!purchase) {
      return { success: false, message: "Gagal membuat nomor purchase order unik." }
    }

    await logAudit({
      accountId,
      actorType: "admin",
      actorId: session?.sub,
      action: "purchase.created",
      entity: "purchase",
      entityId: String(purchase._id),
      details: {
        poNumber: purchase.poNumber,
        itemName: item.name,
        quantity,
        unitPrice,
        totalCost: quantity * unitPrice,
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

export async function recordPurchaseOrderAction(
  accountId: string,
  payload: {
    items: Array<{
      purchaseItemId: string
      quantity: number
      unitPrice: number
      expirationDate?: string
    }>
    supplier?: string
    purchaseDate?: string
    notes?: string
  }
) {
  try {
    const scope = await guardSuperadmin(accountId)
    if (!scope) return UNAUTHORIZED
    accountId = scope

    const lines = payload.items
    if (!Array.isArray(lines) || lines.length === 0 || lines.length > 50) {
      return { success: false, message: "Purchase order harus berisi 1 sampai 50 item." }
    }

    const purchaseDate = payload.purchaseDate ? new Date(payload.purchaseDate) : new Date()
    if (Number.isNaN(purchaseDate.getTime())) return { success: false, message: "Tanggal pembelian tidak valid." }

    const supplier = (payload.supplier || "").trim()
    const notes = (payload.notes || "").trim()
    const seenItemIds = new Set<string>()

    await connectToDatabase()
    const session = await resolveAdminScope(accountId)
    const validatedLines = []
    for (const line of lines) {
      const purchaseItemId = String(line.purchaseItemId || "")
      if (!purchaseItemId || seenItemIds.has(purchaseItemId)) {
        return { success: false, message: "Item purchase tidak boleh kosong atau duplikat dalam satu PO." }
      }
      seenItemIds.add(purchaseItemId)

      const item = await PurchaseItem.findOne({ _id: purchaseItemId, accountId, isActive: true })
      if (!item) return { success: false, message: "Item purchase tidak ditemukan atau tidak aktif." }

      const quantity = Number(line.quantity)
      const qtyError = validatePurchaseQuantity(quantity, !!item.isContinuousWeight)
      if (qtyError) return { success: false, message: `${item.name}: ${qtyError}` }

      const unitPrice = Number(line.unitPrice)
      if (!Number.isFinite(unitPrice) || unitPrice < 0) {
        return { success: false, message: `Harga satuan ${item.name} tidak valid.` }
      }

      let expirationDate: Date | null = null
      if (line.expirationDate) {
        expirationDate = new Date(line.expirationDate)
        if (Number.isNaN(expirationDate.getTime())) {
          return { success: false, message: `Tanggal kadaluarsa ${item.name} tidak valid.` }
        }
      }

      validatedLines.push({ item, quantity, unitPrice, expirationDate })
    }

    const totalAmount = validatedLines.reduce((total, line) => total + line.quantity * line.unitPrice, 0)
    if (!Number.isFinite(totalAmount)) {
      return { success: false, message: "Total nilai purchase order tidak valid." }
    }

    let order: any = null
    let poNumber = ""
    const baseNumber = await generatePoNumber(CentralPurchaseOrder, accountId, purchaseDate, "purchaseDate")
    const prefix = baseNumber.slice(0, 9)
    const sequence = Number(baseNumber.slice(prefix.length)) || 1

    for (let attempt = 0; attempt < 10; attempt++) {
      poNumber = `${prefix}${String(sequence + attempt).padStart(3, "0")}`
      if (await Purchase.exists({ accountId, poNumber })) continue
      try {
        order = await CentralPurchaseOrder.create({
          accountId,
          poNumber,
          supplier,
          purchaseDate,
          notes,
          totalAmount,
          createdBy: session?.sub || "",
        })
        break
      } catch (error: any) {
        if (error?.code !== 11000) throw error
      }
    }
    if (!order) return { success: false, message: "Gagal membuat nomor purchase order unik." }

    const createdPurchases: any[] = []
    try {
      for (const [index, line] of validatedLines.entries()) {
        const costPerUsageUnit = line.item.isContinuousWeight
          ? line.unitPrice / line.item.conversionValue
          : line.unitPrice
        const linePoNumber = `${poNumber}-L${String(index + 1).padStart(2, "0")}`
        const purchase = await Purchase.create({
          accountId,
          poNumber: linePoNumber,
          purchaseOrderId: order._id,
          purchaseItemId: line.item._id,
          itemName: line.item.name,
          hasExpiry: line.item.hasExpiry !== false,
          purchaseDate,
          supplier,
          quantity: line.quantity,
          receivedQuantity: 0,
          stockUnit: line.item.stockUnit,
          usageQty: 0,
          unitPrice: line.unitPrice,
          costPerUsageUnit,
          totalCost: line.quantity * line.unitPrice,
          expirationDate: line.expirationDate,
          notes,
          previousAverageCost: 0,
          newAverageCost: 0,
          receipts: [],
          createdBy: session?.sub || "",
        })
        createdPurchases.push(purchase)
      }

      order.purchaseIds = createdPurchases.map((purchase) => purchase._id)
      await order.save()
    } catch (error) {
      const rollbackErrors: string[] = []
      try {
        if (createdPurchases.length) {
          await Purchase.deleteMany({ _id: { $in: createdPurchases.map((purchase) => purchase._id) }, accountId })
        }
      } catch (rollbackError) {
        rollbackErrors.push((rollbackError as Error).message)
      }
      try {
        await CentralPurchaseOrder.deleteOne({ _id: order._id, accountId })
      } catch (rollbackError) {
        rollbackErrors.push((rollbackError as Error).message)
      }
      if (rollbackErrors.length) {
        throw new Error(`Pembuatan PO gagal dan sebagian data gagal dibersihkan: ${rollbackErrors.join("; ")}`)
      }
      throw error
    }

    await logAudit({
      accountId,
      actorType: "admin",
      actorId: session?.sub,
      action: "purchase_order.created",
      entity: "central_purchase_order",
      entityId: String(order._id),
      details: {
        poNumber,
        supplier,
        itemCount: validatedLines.length,
        totalAmount: order.totalAmount,
      },
    })

    return {
      success: true,
      data: JSON.parse(JSON.stringify({
        order,
        purchases: createdPurchases,
      })),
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
    if (purchase.purchaseOrderId) {
      return { success: false, message: "Item dalam purchase order multi-item tidak bisa diedit per baris." }
    }
    const hasReceiptHistory =
      Number(purchase.receivedQuantity) > 0 ||
      Number(purchase.usageQty) > 0 ||
      (Array.isArray(purchase.receipts) && purchase.receipts.length > 0)
    if (hasReceiptHistory) {
      return { success: false, message: "Purchase tidak bisa diedit setelah ada penerimaan barang." }
    }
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

    const costPerUsageUnit = item.isContinuousWeight ? unitPrice / item.conversionValue : unitPrice
    const totalCost = quantity * unitPrice

    purchase.quantity = quantity
    purchase.stockUnit = item.stockUnit
    purchase.usageQty = 0
    purchase.receivedQuantity = 0
    purchase.unitPrice = unitPrice
    purchase.costPerUsageUnit = costPerUsageUnit
    purchase.totalCost = totalCost
    purchase.purchaseDate = purchaseDate
    purchase.supplier = (payload.supplier ?? purchase.supplier ?? "").trim()
    purchase.expirationDate = expirationDate
    purchase.notes = payload.notes ?? purchase.notes ?? ""
    purchase.previousAverageCost = 0
    purchase.newAverageCost = 0
    await purchase.save()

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

export async function receivePurchasePartialAction(
  accountId: string,
  purchaseId: string,
  payload: {
    quantity: number
    receivedAt?: string
    expirationDate?: string
    notes?: string
  }
) {
  try {
    const scope = await guardSuperadmin(accountId)
    if (!scope) return UNAUTHORIZED
    await connectToDatabase()

    const purchase = await Purchase.findOne({ _id: purchaseId, accountId: scope })
    if (!purchase) return { success: false, message: "Purchase order tidak ditemukan." }
    const centralOrder = purchase.purchaseOrderId
      ? await CentralPurchaseOrder.findOne({ _id: purchase.purchaseOrderId, accountId: scope }).select("poNumber").lean()
      : null

    const item = await PurchaseItem.findOne({ _id: purchase.purchaseItemId, accountId: scope, isActive: true })
    if (!item) return { success: false, message: "Item purchase tidak ditemukan." }

    const quantity = Number(payload.quantity)
    const qtyError = validatePurchaseQuantity(quantity, !!item.isContinuousWeight)
    if (qtyError) return { success: false, message: qtyError }

    const receivedQuantity = getPurchaseReceivedQuantity(purchase, item)
    const remainingQuantity = Math.max(0, Number(purchase.quantity) - receivedQuantity)
    if (quantity > remainingQuantity + 1e-9) {
      return {
        success: false,
        message: `Jumlah penerimaan tidak boleh melebihi sisa PO (${remainingQuantity} ${purchase.stockUnit}).`,
      }
    }

    const receivedAt = payload.receivedAt ? new Date(payload.receivedAt) : new Date()
    if (Number.isNaN(receivedAt.getTime())) return { success: false, message: "Tanggal penerimaan tidak valid." }
    let expirationDate: Date | null = null
    if (payload.expirationDate) {
      expirationDate = new Date(payload.expirationDate)
      if (Number.isNaN(expirationDate.getTime())) {
        return { success: false, message: "Tanggal kadaluarsa tidak valid." }
      }
    }
    if (item.hasExpiry && !expirationDate) {
      return { success: false, message: "Tanggal kadaluarsa wajib diisi untuk item ini." }
    }

    const usageQty = item.isContinuousWeight ? quantity * item.conversionValue : quantity
    const costPerUsageUnit = item.isContinuousWeight
      ? Number(purchase.unitPrice) / item.conversionValue
      : Number(purchase.unitPrice)
    const session = await resolveAdminScope(accountId)
    const receiptId = new Types.ObjectId()
    const poNumber = centralOrder?.poNumber || purchase.poNumber || ""
    const receiptSequence = await CentralStockBatch.countDocuments({
      accountId: scope,
      poNumber,
      originType: "purchase_receipt",
    }) + 1
    const receiptBatchNumber = formatReceiptBatchNumber(
      poNumber || `PUR-${String(purchase._id).slice(-6)}`,
      receiptSequence
    )
    const batch = await CentralStockBatch.create({
      accountId: scope,
      purchaseItemId: item._id,
      purchaseId: purchase._id,
      purchaseOrderId: purchase.purchaseOrderId || null,
      receiptId,
      poNumber,
      supplier: purchase.supplier || "",
      itemName: item.name,
      stockUnit: item.stockUnit,
      usageUnit: item.usageUnit,
      conversionValue: item.conversionValue,
      originType: "purchase_receipt",
      batchNumber: receiptBatchNumber,
      receivedStockQty: quantity,
      receivedUsageQty: usageQty,
      currentUsageQty: usageQty,
      costPerUsageUnit,
      expirationDate,
      receivedAt,
      receivedBy: session?.sub || "",
      status: "active",
    })

    const receipt = {
      _id: receiptId,
      quantity,
      usageQty,
      unitPrice: Number(purchase.unitPrice),
      totalCost: quantity * Number(purchase.unitPrice),
      expirationDate,
      receivedAt,
      previousAverageCost: Number(item.averageCostPerUsageUnit) || 0,
      newAverageCost: 0,
      receivedBy: session?.sub || "",
      notes: (payload.notes || "").trim(),
      centralStockBatchId: batch._id,
      batchNumber: receiptBatchNumber,
    }

    let updatedItem
    try {
      updatedItem = await PurchaseItem.findOneAndUpdate(
        { _id: item._id, accountId: scope, isActive: true },
        [
          {
            $set: {
              centralUsageQty: { $add: [{ $ifNull: ["$centralUsageQty", 0] }, usageQty] },
              centralStockQty: {
                $divide: [{ $add: [{ $ifNull: ["$centralUsageQty", 0] }, usageQty] }, item.conversionValue],
              },
              averageCostPerUsageUnit: {
                $divide: [
                  {
                    $add: [
                      {
                        $multiply: [
                          { $ifNull: ["$centralUsageQty", 0] },
                          { $ifNull: ["$averageCostPerUsageUnit", 0] },
                        ],
                      },
                      usageQty * costPerUsageUnit,
                    ],
                  },
                  { $add: [{ $ifNull: ["$centralUsageQty", 0] }, usageQty] },
                ],
              },
              lastPurchaseAt: receivedAt,
            },
          },
        ],
        { new: true, updatePipeline: true }
      )
    } catch (error) {
      const deleted = await CentralStockBatch.deleteOne({ _id: batch._id, accountId: scope })
      if (deleted.deletedCount !== 1) {
        throw new Error(`Penerimaan gagal diperbarui dan batch ${receiptBatchNumber} perlu direkonsiliasi.`)
      }
      throw error
    }
    if (!updatedItem) {
      const deleted = await CentralStockBatch.deleteOne({ _id: batch._id, accountId: scope })
      if (deleted.deletedCount !== 1) {
        throw new Error(`Item purchase tidak ditemukan dan batch ${receiptBatchNumber} perlu direkonsiliasi.`)
      }
      return { success: false, message: "Item purchase tidak ditemukan saat memperbarui stok." }
    }
    const updatedAverageCost = Number(updatedItem.averageCostPerUsageUnit) || 0
    const updatedUsageQty = Number(updatedItem.centralUsageQty) || usageQty
    const previousUsageQty = Math.max(0, updatedUsageQty - usageQty)
    receipt.previousAverageCost = previousUsageQty > 1e-9
      ? Math.max(0, ((updatedAverageCost * updatedUsageQty) - (usageQty * costPerUsageUnit)) / previousUsageQty)
      : 0
    receipt.newAverageCost = updatedAverageCost

    const updatedPurchase = await Purchase.findOneAndUpdate(
      {
        _id: purchase._id,
        accountId: scope,
        $expr: {
          $and: [
            {
              $eq: [
                { $ifNull: ["$receivedQuantity", 0] },
                Number(purchase.receivedQuantity || 0),
              ],
            },
            {
              $eq: [
                { $ifNull: ["$usageQty", 0] },
                Number(purchase.usageQty || 0),
              ],
            },
            { $lte: [receivedQuantity + quantity, "$quantity"] },
          ],
        },
      },
      {
        $set: {
          receivedQuantity: receivedQuantity + quantity,
          receivedAt,
          previousAverageCost: receipt.previousAverageCost,
          newAverageCost: receipt.newAverageCost,
        },
        $inc: { usageQty },
        $push: { receipts: receipt },
      },
      { new: true, runValidators: true }
    )
    if (!updatedPurchase) {
      const rollback = await PurchaseItem.findOneAndUpdate(
        { _id: item._id, accountId: scope, centralUsageQty: { $gte: usageQty } },
        [
          {
            $set: {
              centralUsageQty: { $subtract: ["$centralUsageQty", usageQty] },
              centralStockQty: { $divide: [{ $subtract: ["$centralUsageQty", usageQty] }, item.conversionValue] },
              averageCostPerUsageUnit: {
                $cond: [
                  { $gt: [{ $subtract: ["$centralUsageQty", usageQty] }, 1e-9] },
                  {
                    $divide: [
                      {
                        $subtract: [
                          { $multiply: ["$centralUsageQty", "$averageCostPerUsageUnit"] },
                          usageQty * costPerUsageUnit,
                        ],
                      },
                      { $subtract: ["$centralUsageQty", usageQty] },
                    ],
                  },
                  0,
                ],
              },
            },
          },
        ],
        { new: true, updatePipeline: true }
      )
      if (!rollback) throw new Error("Penerimaan gagal disimpan dan stok pusat perlu direkonsiliasi.")
      await inventoryItem.updateMany(
        { accountId: scope, purchaseItemId: item._id },
        { $set: { costPerUsageUnit: rollback.averageCostPerUsageUnit } }
      )
      const deleted = await CentralStockBatch.deleteOne({ _id: batch._id, accountId: scope })
      if (deleted.deletedCount !== 1) {
        throw new Error(`Penerimaan gagal disimpan dan batch ${receiptBatchNumber} perlu direkonsiliasi.`)
      }
      return { success: false, message: "Sisa PO berubah saat diproses. Muat ulang dan coba lagi." }
    }

    await inventoryItem.updateMany(
      { accountId: scope, purchaseItemId: item._id },
      { $set: { costPerUsageUnit: updatedItem.averageCostPerUsageUnit } }
    )
    await logAudit({
      accountId: scope,
      actorType: "admin",
      actorId: session?.sub,
      action: "purchase.received_partial",
      entity: "purchase",
      entityId: String(purchase._id),
      details: {
        poNumber: centralOrder?.poNumber || purchase.poNumber,
        itemName: purchase.itemName,
        receivedQuantity: quantity,
        totalReceivedQuantity: updatedPurchase.receivedQuantity,
        remainingQuantity: Math.max(0, Number(purchase.quantity) - updatedPurchase.receivedQuantity),
        previousAverageCost: receipt.previousAverageCost,
        newAverageCost: receipt.newAverageCost,
        batchNumber: receiptBatchNumber,
      },
    })

    return { success: true, data: JSON.parse(JSON.stringify(updatedPurchase)) }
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
    const orderIds = rows
      .map((row) => row.purchaseOrderId)
      .filter(Boolean)
    const orders = orderIds.length
      ? await CentralPurchaseOrder.find({ accountId: scope, _id: { $in: orderIds } })
        .select("_id poNumber")
        .lean()
      : []
    const orderNumbers = new Map(orders.map((order: any) => [String(order._id), order.poNumber]))
    const purchaseItemIds = [...new Set(rows.map((row) => String(row.purchaseItemId)))]
    const purchaseItems = await PurchaseItem.find({ accountId: scope, _id: { $in: purchaseItemIds } })
      .select("_id hasExpiry isContinuousWeight conversionValue")
      .lean()
    const purchaseItemById = new Map(purchaseItems.map((item: any) => [String(item._id), item]))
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
    const data = rows.map((row) => {
      const item = purchaseItemById.get(String(row.purchaseItemId))
      const receivedQuantity = getPurchaseReceivedQuantity(row, item)
      const purchaseData = { ...row }
      delete purchaseData.status
      delete purchaseData.orderedAt
      delete purchaseData.rejectedAt
      delete purchaseData.rejectionReason
      return {
        ...purchaseData,
        poNumber: (row.purchaseOrderId && orderNumbers.get(String(row.purchaseOrderId))) ||
          row.poNumber ||
          `PO-LEGACY-${String(row._id).slice(-8).toUpperCase()}`,
        hasExpiry: item?.hasExpiry !== false,
        receivedQuantity,
        isLatest: latestIds.get(String(row.purchaseItemId)) === String(row._id),
        isGroupedOrder: Boolean(row.purchaseOrderId),
      }
    })
    return { success: true, data: JSON.parse(JSON.stringify(data)) }
  } catch (error: unknown) {
    return { success: false, message: (error as Error).message, data: [] }
  }
}
