"use server"

import { connectToDatabase } from "@/lib/mongodb"
import PurchaseItem from "@/model/purchase-item"
import { inventoryItem } from "@/model/inventory-item"
import { inventoryBatch } from "@/model/inventory-batch"
import { inventoryTransaction } from "@/model/inventory-transaction"
import WasteLog from "@/model/waste-log"
import { branch } from "@/model/branch"
import { guardSuperadmin, UNAUTHORIZED } from "@/lib/action-guard"
import { resolveAdminScope } from "@/lib/auth"
import { validatePurchaseQuantity } from "@/lib/purchase-cost"
import { logAudit } from "@/lib/audit"

export async function getManageStockOverviewAction(accountId: string) {
  try {
    const scope = await guardSuperadmin(accountId)
    if (!scope) return { success: false, message: UNAUTHORIZED.message, data: [] }
    await connectToDatabase()
    const [items, branches, branchStocks] = await Promise.all([
      PurchaseItem.find({ accountId: scope, isActive: true }).sort({ name: 1 }).lean(),
      branch.find({ accountId: scope }).sort({ name: 1 }).lean(),
      inventoryItem.find({ accountId: scope, purchaseItemId: { $ne: null } })
        .populate("branchId", "name")
        .sort({ name: 1 })
        .lean(),
    ])
    return {
      success: true,
      data: JSON.parse(JSON.stringify({ items, branches, branchStocks })),
    }
  } catch (error: unknown) {
    return { success: false, message: (error as Error).message, data: [] }
  }
}

/**
 * Pusat mendistribusikan stok pusat ke cabang. Kuantitas dalam stockUnit.
 * Item inventory cabang dibuat otomatis dari purchase item bila belum ada.
 */
export async function distributeStockAction(
  accountId: string,
  payload: {
    purchaseItemId: string
    branchId: string
    quantity: number
    expirationDate?: string
    notes?: string
  }
) {
  try {
    const scope = await guardSuperadmin(accountId)
    if (!scope) return UNAUTHORIZED
    accountId = scope

    await connectToDatabase()
    const item = await PurchaseItem.findOne({ _id: payload.purchaseItemId, accountId, isActive: true })
    if (!item) return { success: false, message: "Item purchase tidak ditemukan." }

    const quantity = Number(payload.quantity)
    const qtyError = validatePurchaseQuantity(quantity, item.isContinuousWeight)
    if (qtyError) return { success: false, message: qtyError }

    const targetBranch = await branch.findOne({ _id: payload.branchId, accountId }).lean()
    if (!targetBranch) return { success: false, message: "Cabang tidak ditemukan." }

    const usageAmount = quantity * item.conversionValue
    if (usageAmount > (item.centralUsageQty || 0) + 1e-9) {
      return { success: false, message: "Stok pusat tidak mencukupi." }
    }

    let expirationDate: Date | null = null
    if (payload.expirationDate) {
      expirationDate = new Date(payload.expirationDate)
      if (Number.isNaN(expirationDate.getTime())) return { success: false, message: "Tanggal kadaluarsa tidak valid." }
    }

    let branchItemDoc = await inventoryItem.findOne({
      accountId,
      branchId: payload.branchId,
      purchaseItemId: item._id,
    })

    if (!branchItemDoc) {
      branchItemDoc = await inventoryItem.create({
        inventoryTypeId: (targetBranch as any).inventoryId,
        accountId,
        branchId: payload.branchId,
        purchaseItemId: item._id,
        name: item.name,
        stockUnit: item.stockUnit,
        usageUnit: item.usageUnit,
        conversionValue: item.conversionValue,
        hasExpiry: item.hasExpiry,
        isContinuousWeight: item.isContinuousWeight,
        costPerUsageUnit: item.averageCostPerUsageUnit || 0,
        stockQty: 0,
        usageQty: 0,
      })
    } else {
      branchItemDoc.costPerUsageUnit = item.averageCostPerUsageUnit || 0
    }

    branchItemDoc.usageQty += usageAmount
    branchItemDoc.stockQty = branchItemDoc.usageQty / branchItemDoc.conversionValue

    let createdBatchId = null
    if (branchItemDoc.hasExpiry) {
      const batchNumber = `DIST-${Date.now().toString().slice(-6)}-${Math.floor(Math.random() * 1000)}`
      const createdBatch = await inventoryBatch.create({
        inventoryItemId: branchItemDoc._id,
        accountId,
        branchId: branchItemDoc.branchId,
        batchNumber,
        expirationDate,
        initialUsageQty: usageAmount,
        currentUsageQty: usageAmount,
        status: "active",
      })
      createdBatchId = createdBatch._id
    }
    await branchItemDoc.save()

    item.centralUsageQty = Math.max(0, (item.centralUsageQty || 0) - usageAmount)
    item.centralStockQty = item.centralUsageQty / item.conversionValue
    await item.save()

    await inventoryTransaction.create({
      inventoryItemId: branchItemDoc._id,
      inventoryBatchId: createdBatchId,
      accountId,
      branchId: branchItemDoc.branchId,
      type: "in",
      amount: quantity,
      source: "DISTRIBUSI PUSAT",
      isEditable: false,
    })

    const session = await resolveAdminScope(accountId)
    await logAudit({
      accountId,
      branchId: String(payload.branchId),
      actorType: "admin",
      actorId: session?.sub,
      action: "stock.distributed",
      entity: "purchase_item",
      entityId: String(item._id),
      details: { itemName: item.name, branchName: (targetBranch as any).name, quantity, unit: item.stockUnit },
    })

    return { success: true }
  } catch (error: unknown) {
    return { success: false, message: (error as Error).message }
  }
}

/** Pusat membuang stok pusat (waste log lokasi central). Kuantitas dalam usageUnit. */
export async function centralWasteAction(
  accountId: string,
  payload: {
    purchaseItemId: string
    quantity: number
    reason: "expired" | "spoiled" | "damaged" | "overproduction" | "other"
    notes?: string
  }
) {
  try {
    const scope = await guardSuperadmin(accountId)
    if (!scope) return UNAUTHORIZED
    accountId = scope

    const quantity = Number(payload.quantity)
    if (!Number.isFinite(quantity) || quantity <= 0) {
      return { success: false, message: "Jumlah waste tidak valid." }
    }

    await connectToDatabase()
    const item = await PurchaseItem.findOne({ _id: payload.purchaseItemId, accountId, isActive: true })
    if (!item) return { success: false, message: "Item purchase tidak ditemukan." }
    if (quantity > (item.centralUsageQty || 0) + 1e-9) {
      return { success: false, message: "Stok pusat tidak mencukupi." }
    }

    const costAmount = quantity * (item.averageCostPerUsageUnit || 0)

    item.centralUsageQty = Math.max(0, item.centralUsageQty - quantity)
    item.centralStockQty = item.centralUsageQty / item.conversionValue
    await item.save()

    const session = await resolveAdminScope(accountId)
    await WasteLog.create({
      accountId,
      branchId: null,
      location: "central",
      purchaseItemId: item._id,
      itemName: item.name,
      quantity,
      unit: item.usageUnit,
      reason: payload.reason || "other",
      costAmount,
      notes: payload.notes || "",
      createdBy: session?.sub || "",
    })

    await logAudit({
      accountId,
      actorType: "admin",
      actorId: session?.sub,
      action: "waste.central_created",
      entity: "purchase_item",
      entityId: String(item._id),
      details: { itemName: item.name, quantity, unit: item.usageUnit, reason: payload.reason, costAmount },
    })

    return { success: true }
  } catch (error: unknown) {
    return { success: false, message: (error as Error).message }
  }
}
