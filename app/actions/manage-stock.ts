"use server"

import { connectToDatabase } from "@/lib/mongodb"
import PurchaseItem from "@/model/purchase-item"
import { inventoryItem } from "@/model/inventory-item"
import StockTransfer from "@/model/stock-transfer"
import WasteLog from "@/model/waste-log"
import CentralStockBatch from "@/model/central-stock-batch"
import { branch } from "@/model/branch"
import { guardSuperadmin, UNAUTHORIZED } from "@/lib/action-guard"
import { resolveAdminScope } from "@/lib/auth"
import { validatePurchaseQuantity } from "@/lib/purchase-cost"
import { logAudit } from "@/lib/audit"
import {
  consumeCentralBatches,
  ensureCentralBatchCoverage,
  restoreCentralBatchAllocations,
} from "@/lib/central-stock-batches"

export async function getManageStockOverviewAction(accountId: string) {
  try {
    const scope = await guardSuperadmin(accountId)
    if (!scope) return { success: false, message: UNAUTHORIZED.message, data: [] }
    await connectToDatabase()
    const [items, branches, branchStocks, transfers] = await Promise.all([
      PurchaseItem.find({ accountId: scope, isActive: true }).sort({ name: 1 }).lean(),
      branch.find({ accountId: scope }).sort({ name: 1 }).lean(),
      inventoryItem.find({ accountId: scope, purchaseItemId: { $ne: null } })
        .populate("branchId", "name")
        .sort({ name: 1 })
        .lean(),
      StockTransfer.find({ accountId: scope })
        .populate("branchId", "name")
        .sort({ sentAt: -1 })
        .limit(100)
        .lean(),
    ])
    return {
      success: true,
      data: JSON.parse(JSON.stringify({ items, branches, branchStocks, transfers })),
    }
  } catch (error: unknown) {
    return { success: false, message: (error as Error).message, data: [] }
  }
}

export async function getCentralStockBatchesAction(
  accountId: string,
  page = 1,
  purchaseItemId = ""
) {
  try {
    const scope = await guardSuperadmin(accountId)
    if (!scope) return { success: false, message: UNAUTHORIZED.message, data: [], total: 0 }
    await connectToDatabase()
    const pageSize = 50
    const safePage = Number.isInteger(page) && page > 0 ? page : 1
    const filter: Record<string, unknown> = { accountId: scope }
    if (purchaseItemId) filter.purchaseItemId = purchaseItemId
    const itemsWithUntrackedStock = await PurchaseItem.find({
      accountId: scope,
      centralUsageQty: { $gt: 0 },
      ...(purchaseItemId ? { _id: purchaseItemId } : {}),
    }).lean()
    for (const item of itemsWithUntrackedStock) {
      await ensureCentralBatchCoverage(scope, item)
    }
    const [batches, total] = await Promise.all([
      CentralStockBatch.find(filter)
        .sort({ receivedAt: -1, _id: -1 })
        .skip((safePage - 1) * pageSize)
        .limit(pageSize)
        .lean(),
      CentralStockBatch.countDocuments(filter),
    ])
    const batchIds = batches.map((batch: { _id: unknown }) => batch._id)
    const transfers = batchIds.length
      ? await StockTransfer.find({
          accountId: scope,
          "batchAllocations.centralStockBatchId": { $in: batchIds },
        })
          .populate("branchId", "name")
          .select("branchId status sentAt receivedAt batchAllocations batchReceiptAllocations")
          .lean()
      : []
    const transferAllocationsByBatch = new Map<string, Array<Record<string, unknown>>>()
    for (const transfer of transfers as any[]) {
      for (const allocation of transfer.batchAllocations || []) {
        const batchId = String(allocation.centralStockBatchId)
        const receivedUsageQty = (transfer.batchReceiptAllocations || [])
          .filter((received: { centralStockBatchId: unknown }) =>
            String(received.centralStockBatchId) === batchId)
          .reduce((sum: number, received: { usageQuantity: number }) =>
            sum + Number(received.usageQuantity || 0), 0)
        const allocations = transferAllocationsByBatch.get(batchId) || []
        allocations.push({
          transferId: String(transfer._id),
          branchName: transfer.branchId?.name || "Cabang",
          status: transfer.status,
          sentAt: transfer.sentAt,
          receivedAt: transfer.receivedAt,
          sentUsageQty: Number(allocation.usageQuantity),
          receivedUsageQty: transfer.status === "received" ? receivedUsageQty : null,
        })
        transferAllocationsByBatch.set(batchId, allocations)
      }
    }
    return {
      success: true,
      data: JSON.parse(JSON.stringify(batches.map((batch: { _id: unknown }) => ({
        ...batch,
        transferAllocations: transferAllocationsByBatch.get(String(batch._id)) || [],
      })))),
      total,
      page: safePage,
      pageSize,
    }
  } catch (error: unknown) {
    return { success: false, message: (error as Error).message, data: [], total: 0 }
  }
}

export async function getStockTransferHistoryAction(accountId: string) {
  try {
    const scope = await guardSuperadmin(accountId)
    if (!scope) return { success: false, message: UNAUTHORIZED.message, data: [] }
    await connectToDatabase()

    const transfers = await StockTransfer.find({ accountId: scope })
      .populate("branchId", "name")
      .sort({ sentAt: -1 })
      .limit(100)
      .lean()

    return { success: true, data: JSON.parse(JSON.stringify(transfers)) }
  } catch (error: unknown) {
    return { success: false, message: (error as Error).message, data: [] }
  }
}

/**
 * Pengiriman mengurangi stok pusat; stok cabang baru bertambah setelah cabang
 * mengonfirmasi jumlah yang benar-benar diterima.
 */
export async function distributeStockAction(
  accountId: string,
  payload: {
    purchaseItemId: string
    branchId: string
    quantity: number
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
    const targetBranchName = (targetBranch as { name?: string }).name || ""

    const usageAmount = quantity * item.conversionValue
    const batchAllocations = await consumeCentralBatches(accountId, item, usageAmount)
    const updatedItem = await PurchaseItem.findOneAndUpdate(
      {
        _id: item._id,
        accountId,
        isActive: true,
        $expr: {
          $gte: [
            { $add: [{ $ifNull: ["$centralUsageQty", 0] }, 1e-9] },
            usageAmount,
          ],
        },
      },
      [
        {
          $set: {
            centralUsageQty: {
              $max: [0, { $subtract: [{ $ifNull: ["$centralUsageQty", 0] }, usageAmount] }],
            },
            centralStockQty: {
              $divide: [
                { $max: [0, { $subtract: [{ $ifNull: ["$centralUsageQty", 0] }, usageAmount] }] },
                item.conversionValue,
              ],
            },
          },
        },
      ],
      { new: true, updatePipeline: true }
    )
    if (!updatedItem) {
      await restoreCentralBatchAllocations(accountId, batchAllocations)
      return { success: false, message: "Stok pusat tidak mencukupi." }
    }

    let transfer
    try {
      transfer = await StockTransfer.create({
        accountId,
        branchId: payload.branchId,
        purchaseItemId: updatedItem._id,
        itemName: updatedItem.name,
        stockUnit: updatedItem.stockUnit,
        usageUnit: updatedItem.usageUnit,
        conversionValue: updatedItem.conversionValue,
        isContinuousWeight: updatedItem.isContinuousWeight,
        hasExpiry: updatedItem.hasExpiry,
        costPerUsageUnit: updatedItem.averageCostPerUsageUnit || 0,
        sentQuantity: quantity,
        expirationDate: batchAllocations.length === 1 ? batchAllocations[0].expirationDate : null,
        batchAllocations,
        notes: payload.notes || "",
        sentBy: (await resolveAdminScope(accountId))?.sub || "",
      })
    } catch (error) {
      try {
        const restored = await PurchaseItem.updateOne(
          { _id: item._id, accountId },
          { $inc: { centralUsageQty: usageAmount, centralStockQty: quantity } }
        )
        if (restored.matchedCount !== 1) throw new Error("stok pusat aggregate tidak dapat dipulihkan")
        await restoreCentralBatchAllocations(accountId, batchAllocations)
      } catch (rollbackError) {
        throw new Error(`Transfer gagal dan rekonsiliasi stok diperlukan: ${(rollbackError as Error).message}`)
      }
      throw error
    }

    const session = await resolveAdminScope(accountId)
    await logAudit({
      accountId,
      branchId: String(payload.branchId),
      actorType: "admin",
      actorId: session?.sub,
      action: "stock.transfer_sent",
      entity: "stock_transfer",
      entityId: String(transfer._id),
      details: {
        itemName: updatedItem.name,
        branchName: targetBranchName,
        quantity,
        unit: updatedItem.stockUnit,
        batchNumbers: batchAllocations.map((allocation) => allocation.batchNumber),
      },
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

    const batchAllocations = await consumeCentralBatches(accountId, item, quantity)
    const updatedItem = await PurchaseItem.findOneAndUpdate(
      {
        _id: item._id,
        accountId,
        $expr: { $gte: [{ $ifNull: ["$centralUsageQty", 0] }, quantity] },
      },
      [
        {
          $set: {
            centralUsageQty: { $subtract: [{ $ifNull: ["$centralUsageQty", 0] }, quantity] },
            centralStockQty: {
              $divide: [{ $subtract: [{ $ifNull: ["$centralUsageQty", 0] }, quantity] }, item.conversionValue],
            },
          },
        },
      ],
      { new: true, updatePipeline: true }
    )
    if (!updatedItem) {
      await restoreCentralBatchAllocations(accountId, batchAllocations)
      return { success: false, message: "Stok pusat tidak mencukupi." }
    }

    const costAmount = quantity * (item.averageCostPerUsageUnit || 0)
    const session = await resolveAdminScope(accountId)
    try {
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
        batchAllocations: batchAllocations.map(({ centralStockBatchId, batchNumber, usageQuantity }) => ({
          centralStockBatchId,
          batchNumber,
          usageQuantity,
        })),
        notes: payload.notes || "",
        createdBy: session?.sub || "",
      })
    } catch (error) {
      try {
        const restored = await PurchaseItem.updateOne(
          { _id: item._id, accountId },
          { $inc: { centralUsageQty: quantity, centralStockQty: quantity / item.conversionValue } }
        )
        if (restored.matchedCount !== 1) throw new Error("stok pusat aggregate tidak dapat dipulihkan")
        await restoreCentralBatchAllocations(accountId, batchAllocations)
      } catch (rollbackError) {
        throw new Error(`Waste gagal disimpan dan rekonsiliasi stok diperlukan: ${(rollbackError as Error).message}`)
      }
      throw error
    }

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
