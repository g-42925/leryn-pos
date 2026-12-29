"use server"

import { connectToDatabase } from "@/lib/mongodb"
import PurchaseOrder from "@/model/purchase-order"
import WasteLog from "@/model/waste-log"
import Branch from "@/model/branch"
import { inventoryItem } from "@/model/inventory-item"
import { inventoryBatch } from "@/model/inventory-batch"
import PurchaseItem from "@/model/purchase-item"
import { guardBranch, guardSuperadmin, UNAUTHORIZED } from "@/lib/action-guard"
import { resolveAdminScope } from "@/lib/auth"
import { applyStockMovement, restoreStockAtomic } from "@/lib/inventory"
import { logAudit } from "@/lib/audit"
import { planCentralBatchUndo } from "@/lib/central-batch-allocation"
import { ensureCentralBatchCoverage, restoreCentralBatchAllocations } from "@/lib/central-stock-batches"
import { generatePoNumber } from "@/lib/po-number"

export async function listPurchaseOrdersAction(accountId: string, branchId: string) {
  try {
    const scope = await guardBranch(accountId, branchId)
    if (!scope) return UNAUTHORIZED
    await connectToDatabase()
    const rows = await PurchaseOrder.find({ accountId, branchId }).sort({ createdAt: -1 }).limit(100).lean()
    return { success: true, data: JSON.parse(JSON.stringify(rows)) }
  } catch (error: unknown) {
    return { success: false, message: (error as Error).message }
  }
}

export async function createPurchaseOrderAction(
  accountId: string,
  branchId: string,
  payload: {
    supplier: string
    notes?: string
    items: { inventoryItemId: string; quantity: number; unitCost?: number; expirationDate?: string }[]
  }
) {
  try {
    const scope = await guardBranch(accountId, branchId)
    if (!scope) return UNAUTHORIZED
    if (!payload.items?.length) return { success: false, message: "Tambahkan minimal satu item." }

    await connectToDatabase()

    const ids = payload.items.map((i) => i.inventoryItemId)
    const itemsDb = await inventoryItem.find({ _id: { $in: ids }, accountId, branchId }).lean<any[]>()
    const byId = new Map(itemsDb.map((i) => [String(i._id), i]))

    const items = payload.items.map((input) => {
      const dbItem = byId.get(input.inventoryItemId)
      if (!dbItem) throw new Error("Item inventori tidak ditemukan.")
      const quantity = Number(input.quantity)
      if (!Number.isFinite(quantity) || quantity <= 0) throw new Error("Jumlah item tidak valid.")
      return {
        inventoryItemId: dbItem._id,
        name: dbItem.name,
        quantity,
        unit: dbItem.stockUnit,
        unitCost: Math.max(0, Number(input.unitCost) || 0),
        expirationDate: input.expirationDate || "",
      }
    })

    const totalAmount = items.reduce((sum, item) => sum + item.quantity * item.unitCost, 0)
    const poNumber = await generatePoNumber(PurchaseOrder, scope.accountId, new Date(), "createdAt")

    const po = await PurchaseOrder.create({
      accountId,
      branchId,
      poNumber,
      supplier: payload.supplier || "",
      status: "ordered",
      items,
      totalAmount,
      notes: payload.notes || "",
    })

    await logAudit({
      accountId,
      branchId,
      action: "purchase_order.created",
      entity: "purchase_order",
      entityId: String(po._id),
      details: { poNumber, supplier: po.supplier, totalAmount, items: items.length },
    })

    return { success: true, data: { _id: String(po._id), poNumber } }
  } catch (error: unknown) {
    return { success: false, message: (error as Error).message }
  }
}

export async function receivePurchaseOrderAction(accountId: string, branchId: string, poId: string) {
  try {
    const scope = await guardBranch(accountId, branchId)
    if (!scope) return UNAUTHORIZED
    await connectToDatabase()

    const po = await PurchaseOrder.findOne({ _id: poId, accountId, branchId })
    if (!po) return { success: false, message: "Purchase order tidak ditemukan." }
    if (po.status === "received") return { success: false, message: "PO ini sudah diterima." }
    if (po.status === "cancelled") return { success: false, message: "PO ini dibatalkan." }

    po.status = "received"
    po.receivedAt = new Date()
    await po.save()

    const errors: string[] = []
    for (const item of po.items) {
      const result = await applyStockMovement({
        itemId: String(item.inventoryItemId),
        accountId,
        type: "in",
        amount: item.quantity,
        expirationDateStr: item.expirationDate || undefined,
        source: `PO ${po.poNumber}`,
        isEditable: false,
      })
      if (!result.success) errors.push(`${item.name}: ${result.message}`)
    }

    await logAudit({
      accountId,
      branchId,
      action: "purchase_order.received",
      entity: "purchase_order",
      entityId: String(po._id),
      details: { poNumber: po.poNumber, totalAmount: po.totalAmount, errors },
    })

    return { success: true, data: { errors } }
  } catch (error: unknown) {
    return { success: false, message: (error as Error).message }
  }
}

export async function cancelPurchaseOrderAction(accountId: string, branchId: string, poId: string) {
  try {
    const scope = await guardBranch(accountId, branchId)
    if (!scope) return UNAUTHORIZED
    await connectToDatabase()
    const po = await PurchaseOrder.findOne({ _id: poId, accountId, branchId })
    if (!po) return { success: false, message: "Purchase order tidak ditemukan." }
    if (po.status === "received") return { success: false, message: "PO yang sudah diterima tidak bisa dibatalkan." }
    po.status = "cancelled"
    await po.save()
    return { success: true }
  } catch (error: unknown) {
    return { success: false, message: (error as Error).message }
  }
}

export async function listWasteLogsAction(accountId: string, branchId: string) {
  try {
    const scope = await guardBranch(accountId, branchId)
    if (!scope) return UNAUTHORIZED
    await connectToDatabase()
    const rows = await WasteLog.find({ accountId: scope.accountId, branchId: scope.branchId }).sort({ createdAt: -1 }).limit(200).lean()
    return { success: true, data: JSON.parse(JSON.stringify(rows)) }
  } catch (error: unknown) {
    return { success: false, message: (error as Error).message }
  }
}

export async function listAllWasteLogsAction(accountId: string) {
  try {
    const scope = await guardSuperadmin(accountId)
    if (!scope) return { success: false, message: UNAUTHORIZED.message, data: [] }
    await connectToDatabase()
    const rows = await WasteLog.find({ accountId: scope })
      .populate({ path: "branchId", model: Branch, select: "name" })
      .sort({ createdAt: -1 })
      .limit(300)
      .lean()
    return { success: true, data: JSON.parse(JSON.stringify(rows)) }
  } catch (error: unknown) {
    return { success: false, message: (error as Error).message, data: [] }
  }
}

export async function createWasteLogAction(
  accountId: string,
  branchId: string,
  payload: {
    inventoryItemId: string
    quantity: number
    reason: "expired" | "spoiled" | "damaged" | "overproduction" | "other"
    notes?: string
  }
) {
  try {
    const scope = await guardBranch(accountId, branchId)
    if (!scope) return UNAUTHORIZED

    const quantity = Number(payload.quantity)
    if (!Number.isFinite(quantity) || quantity <= 0) {
      return { success: false, message: "Jumlah waste tidak valid." }
    }

    await connectToDatabase()
    const item = await inventoryItem.findOne({ _id: payload.inventoryItemId, accountId: scope.accountId, branchId: scope.branchId })
    if (!item) return { success: false, message: "Item inventori tidak ditemukan." }

    const result = await applyStockMovement({
      itemId: String(item._id),
      accountId,
      type: "out",
      amount: quantity,
      source: `WASTE:${payload.reason}`,
      isEditable: false,
    })
    if (!result.success) return { success: false, message: result.message }

    await WasteLog.create({
      accountId: scope.accountId,
      branchId: scope.branchId,
      inventoryItemId: item._id,
      itemName: item.name,
      quantity,
      unit: item.usageUnit,
      reason: payload.reason,
      costAmount: quantity * (item.costPerUsageUnit || 0),
      notes: payload.notes || "",
    })

    await logAudit({
      accountId,
      branchId,
      action: "waste.created",
      entity: "inventory_item",
      entityId: String(item._id),
      details: { itemName: item.name, quantity, reason: payload.reason },
    })

    return { success: true }
  } catch (error: unknown) {
    return { success: false, message: (error as Error).message }
  }
}

/** Batalkan sebagian atau seluruh catatan waste: kembalikan jumlah (usageUnit) ke stok asal. */
export async function undoWasteLogAction(accountId: string, wasteLogId: string, quantity: number) {
  try {
    const session = await resolveAdminScope(accountId)
    if (!session) return UNAUTHORIZED
    const isSuperadmin = session.role === "superadmin"
    if (!isSuperadmin && !session.branchId) return UNAUTHORIZED

    if (!Number.isFinite(quantity) || quantity <= 0) {
      return { success: false, message: "Jumlah undo harus lebih dari 0." }
    }

    await connectToDatabase()
    const log = await WasteLog.findOne({ _id: wasteLogId, accountId: session.accountId })
    if (!log) return { success: false, message: "Catatan waste tidak ditemukan." }
    if (log.location === "central" && !isSuperadmin) return UNAUTHORIZED
    if (log.location === "branch" && !isSuperadmin && String(log.branchId) !== String(session.branchId)) {
      return UNAUTHORIZED
    }

    const remaining = log.quantity - (log.undoneQty || 0)
    if (quantity > remaining + 1e-9) {
      return { success: false, message: `Jumlah undo melebihi sisa waste (sisa ${remaining} ${log.unit}).` }
    }

    // Kunci log terlebih dahulu supaya undo ganda tidak melewati sisa yang tersedia.
    const updatedLog = await WasteLog.findOneAndUpdate(
      {
        _id: log._id,
        accountId: session.accountId,
        $expr: {
          $and: [
            { $eq: [{ $ifNull: ["$undoneQty", 0] }, Number(log.undoneQty || 0)] },
            { $lte: [{ $add: [{ $ifNull: ["$undoneQty", 0] }, quantity] }, "$quantity"] },
          ],
        },
      },
      { $inc: { undoneQty: quantity } },
      { new: true }
    )
    if (!updatedLog) {
      return { success: false, message: "Jumlah undo melebihi sisa waste yang tercatat." }
    }

    try {
      if (log.location === "central") {
        const item = await PurchaseItem.findOne({ _id: log.purchaseItemId, accountId: session.accountId })
        if (!item) throw new Error("Item purchase tidak ditemukan.")
        const batchAllocations = Array.isArray(log.batchAllocations) ? log.batchAllocations : []
        const batchUndo = batchAllocations.length
          ? planCentralBatchUndo(
              batchAllocations.map((allocation: { centralStockBatchId: unknown; batchNumber: string; usageQuantity: number }) => ({
                centralStockBatchId: String(allocation.centralStockBatchId),
                batchNumber: allocation.batchNumber,
                usageQuantity: Number(allocation.usageQuantity),
              })),
              Number(log.undoneQty || 0),
              quantity
            )
          : []
        if (!batchUndo) throw new Error("Alokasi batch waste tidak cukup untuk jumlah undo ini.")

        const updatedItem = await PurchaseItem.findOneAndUpdate(
          { _id: item._id, accountId: session.accountId },
          [
            {
              $set: {
                centralUsageQty: { $add: [{ $ifNull: ["$centralUsageQty", 0] }, quantity] },
                centralStockQty: {
                  $divide: [{ $add: [{ $ifNull: ["$centralUsageQty", 0] }, quantity] }, item.conversionValue || 1],
                },
              },
            },
          ],
          { new: true, updatePipeline: true }
        )
        if (!updatedItem) throw new Error("Stok pusat gagal diperbarui.")
        try {
          if (batchUndo.length) {
            await restoreCentralBatchAllocations(session.accountId, batchUndo)
          } else {
            await ensureCentralBatchCoverage(session.accountId, updatedItem)
          }
        } catch (batchError) {
          const rolledBack = await PurchaseItem.updateOne(
            { _id: item._id, accountId: session.accountId, centralUsageQty: { $gte: quantity } },
            { $inc: { centralUsageQty: -quantity, centralStockQty: -quantity / (item.conversionValue || 1) } }
          )
          if (rolledBack.matchedCount !== 1) {
            throw new Error(`Batch waste gagal dipulihkan dan stok pusat perlu direkonsiliasi: ${(batchError as Error).message}`)
          }
          throw batchError
        }
      } else {
        const item = await inventoryItem.findOne({ _id: log.inventoryItemId, accountId: session.accountId })
        if (!item) throw new Error("Item inventori tidak ditemukan.")
        await restoreStockAtomic({
          itemId: String(item._id),
          accountId: session.accountId,
          amount: quantity,
          source: "UNDO WASTE",
        })

        if (item.hasExpiry !== false) {
          const batch = await inventoryBatch
            .findOne({ inventoryItemId: item._id, accountId: session.accountId, branchId: item.branchId, status: "active" })
            .sort({ createdAt: -1 })
          if (batch) {
            batch.currentUsageQty = (batch.currentUsageQty || 0) + quantity
            await batch.save()
          } else {
            await inventoryBatch.create({
              accountId: session.accountId,
              branchId: item.branchId,
              inventoryItemId: item._id,
              batchNumber: `UNDO-WASTE-${Date.now()}`,
              expirationDate: null,
              initialUsageQty: quantity,
              currentUsageQty: quantity,
              status: "active",
            })
          }
        }
      }
    } catch (restoreError: unknown) {
      // Gagal mengembalikan stok: kembalikan penanda undo agar bisa dicoba lagi.
      await WasteLog.updateOne({ _id: log._id }, { $inc: { undoneQty: -quantity } })
      throw restoreError
    }

    await logAudit({
      accountId: session.accountId,
      branchId: log.location === "branch" ? String(log.branchId) : undefined,
      action: "waste.undone",
      entity: "waste_log",
      entityId: String(log._id),
      details: {
        itemName: log.itemName,
        quantity,
        unit: log.unit,
        remaining: updatedLog.quantity - updatedLog.undoneQty,
      },
    })

    return {
      success: true,
      data: { undoneQty: updatedLog.undoneQty, remaining: updatedLog.quantity - updatedLog.undoneQty },
    }
  } catch (error: unknown) {
    return { success: false, message: (error as Error).message }
  }
}
