"use server"

import { Types } from "mongoose"
import { connectToDatabase } from "@/lib/mongodb"
import { inventoryItem } from "@/model/inventory-item"
import { inventoryBatch } from "@/model/inventory-batch"
import { inventoryTransaction } from "@/model/inventory-transaction"
import { guardAdmin, guardRead, UNAUTHORIZED } from "@/lib/action-guard"
import PurchaseItem from "@/model/purchase-item"
import StockTransfer from "@/model/stock-transfer"
import { branch } from "@/model/branch"
import WasteLog from "@/model/waste-log"
import { hasPermission, resolveAdminScope } from "@/lib/auth"
import { logAudit } from "@/lib/audit"
import { validateStockTransferReceipt } from "@/lib/stock-transfer"
import { planCentralBatchAllocation } from "@/lib/central-batch-allocation"

async function resolveInventoryManagerBranch(accountId: string, requestedBranchId?: string) {
  const session = await resolveAdminScope(accountId)
  if (!session || !hasPermission(session, "mengelola inventory")) return null

  const branchId = session.role === "superadmin" ? requestedBranchId : session.branchId
  if (!branchId || (session.role !== "superadmin" && requestedBranchId && requestedBranchId !== branchId)) {
    return null
  }

  return { accountId: session.accountId, branchId, actorId: session.sub || "" }
}

export async function getStockTransfersForBranchAction(accountId: string, requestedBranchId?: string) {
  try {
    const scope = await resolveInventoryManagerBranch(accountId, requestedBranchId)
    if (!scope) return { success: false, message: UNAUTHORIZED.message, data: [] }

    await connectToDatabase()
    const targetBranch = await branch.findOne({ _id: scope.branchId, accountId: scope.accountId }).lean()
    if (!targetBranch) return { success: false, message: "Cabang tidak ditemukan.", data: [] }

    const [pendingTransfers, receivedTransfers] = await Promise.all([
      StockTransfer.find({
        accountId: scope.accountId,
        branchId: scope.branchId,
        status: "sent",
      }).sort({ sentAt: -1 }).lean(),
      StockTransfer.find({
        accountId: scope.accountId,
        branchId: scope.branchId,
        status: "received",
      }).sort({ receivedAt: -1 }).limit(20).lean(),
    ])
    const transfers = [...pendingTransfers, ...receivedTransfers]
      .sort((a, b) => new Date(b.sentAt).getTime() - new Date(a.sentAt).getTime())

    return { success: true, data: JSON.parse(JSON.stringify(transfers)) }
  } catch (error: unknown) {
    return { success: false, message: (error as Error).message, data: [] }
  }
}

export async function receiveStockTransferAction(
  accountId: string,
  requestedBranchId: string,
  transferId: string,
  receivedQuantity: number,
  receiptNotes = ""
) {
  try {
    const scope = await resolveInventoryManagerBranch(accountId, requestedBranchId)
    if (!scope) return UNAUTHORIZED

    const quantity = Number(receivedQuantity)
    const notes = String(receiptNotes || "").trim()
    await connectToDatabase()
    const targetBranch = await branch.findOne({ _id: scope.branchId, accountId: scope.accountId }).lean()
    if (!targetBranch) return { success: false, message: "Cabang tidak ditemukan." }

    const transfer = await StockTransfer.findOne({
      _id: transferId,
      accountId: scope.accountId,
      branchId: scope.branchId,
      status: "sent",
    })
    if (!transfer) {
      return { success: false, message: "Transfer tidak ditemukan atau sudah dikonfirmasi." }
    }
    const quantityError = validateStockTransferReceipt(
      transfer.sentQuantity,
      quantity,
      transfer.isContinuousWeight,
      notes
    )
    if (quantityError) return { success: false, message: quantityError }

    const shippedAllocations = Array.isArray(transfer.batchAllocations) ? transfer.batchAllocations : []
    const receivedUsageQty = quantity * transfer.conversionValue
    const plannedReceipt = shippedAllocations.length
      ? planCentralBatchAllocation(
          shippedAllocations.map((allocation: {
            centralStockBatchId: unknown
            batchNumber: string
            usageQuantity: number
            expirationDate?: Date | null
            receivedAt?: Date | null
          }) => ({
            _id: String(allocation.centralStockBatchId),
            batchNumber: allocation.batchNumber,
            currentUsageQty: Number(allocation.usageQuantity),
            expirationDate: allocation.expirationDate || null,
            receivedAt: allocation.receivedAt || null,
          })),
          receivedUsageQty,
          transfer.conversionValue
        )
      : []
    if (shippedAllocations.length && !plannedReceipt) {
      return { success: false, message: "Alokasi batch transfer tidak cukup untuk jumlah yang diterima." }
    }
    const batchReceiptAllocations = plannedReceipt
      ? plannedReceipt.map((allocation) => {
          const source = shippedAllocations.find((entry: {
            centralStockBatchId: unknown
            purchaseId?: unknown
            purchaseOrderId?: unknown
            poNumber?: string
            receivedAt?: Date | null
          }) =>
            String(entry.centralStockBatchId) === allocation.centralStockBatchId)
          return {
            ...allocation,
            purchaseId: source?.purchaseId || null,
            purchaseOrderId: source?.purchaseOrderId || null,
            poNumber: source?.poNumber || "",
            receivedAt: source?.receivedAt || null,
          }
        })
      : []

    const claimedTransfer = await StockTransfer.findOneAndUpdate(
      {
        _id: transfer._id,
        accountId: scope.accountId,
        branchId: scope.branchId,
        status: "sent",
      },
      {
        $set: {
          status: "received",
          receivedQuantity: quantity,
          receiptNotes: notes,
          receivedBy: scope.actorId,
          receivedAt: new Date(),
          batchReceiptAllocations,
        },
      },
      { new: true }
    )
    if (!claimedTransfer) {
      return { success: false, message: "Transfer sudah dikonfirmasi oleh pengguna lain." }
    }

    let branchItemId: Types.ObjectId | null = null
    const batchIds: Types.ObjectId[] = []
    let stockApplied = false
    try {
      if (quantity > 0) {
        const usageAmount = quantity * transfer.conversionValue
        const branchItem = await inventoryItem.findOneAndUpdate(
          {
            accountId: scope.accountId,
            branchId: scope.branchId,
            purchaseItemId: transfer.purchaseItemId,
          },
          {
            $setOnInsert: {
              accountId: scope.accountId,
              branchId: scope.branchId,
              purchaseItemId: transfer.purchaseItemId,
              name: transfer.itemName,
              stockUnit: transfer.stockUnit,
              usageUnit: transfer.usageUnit,
              conversionValue: transfer.conversionValue,
              hasExpiry: transfer.hasExpiry,
              isContinuousWeight: transfer.isContinuousWeight,
              stockQty: 0,
              usageQty: 0,
            },
            $set: { costPerUsageUnit: transfer.costPerUsageUnit },
          },
          { new: true, upsert: true, setDefaultsOnInsert: true }
        )
        if (!branchItem) throw new Error("Item inventory cabang gagal disiapkan.")
        branchItemId = branchItem._id

        if (transfer.hasExpiry && shippedAllocations.length) {
          for (const [index, allocation] of batchReceiptAllocations.entries()) {
            const batch = await inventoryBatch.create({
              inventoryItemId: branchItem._id,
              accountId: scope.accountId,
              branchId: scope.branchId,
              batchNumber: `DIST-${transfer._id}-${index + 1}`,
              sourceCentralBatchId: allocation.centralStockBatchId,
              sourceBatchNumber: allocation.batchNumber,
              sourcePurchaseId: allocation.purchaseId,
              sourcePurchaseOrderId: allocation.purchaseOrderId,
              sourcePoNumber: allocation.poNumber,
              expirationDate: allocation.expirationDate,
              initialUsageQty: allocation.usageQuantity,
              currentUsageQty: allocation.usageQuantity,
              status: "active",
            })
            batchIds.push(batch._id)
          }
        } else if (transfer.hasExpiry) {
          const batch = await inventoryBatch.create({
            inventoryItemId: branchItem._id,
            accountId: scope.accountId,
            branchId: scope.branchId,
            batchNumber: `DIST-${transfer._id}`,
            expirationDate: transfer.expirationDate,
            initialUsageQty: usageAmount,
            currentUsageQty: usageAmount,
            status: "active",
          })
          batchIds.push(batch._id)
        }

        const updated = await inventoryItem.updateOne(
          { _id: branchItem._id, accountId: scope.accountId, branchId: scope.branchId },
          {
            $inc: { usageQty: usageAmount, stockQty: quantity },
            $set: { costPerUsageUnit: transfer.costPerUsageUnit },
          }
        )
        if (updated.matchedCount !== 1) throw new Error("Stok item cabang gagal diperbarui.")
        stockApplied = true

        await inventoryTransaction.create({
          inventoryItemId: branchItem._id,
          inventoryBatchId: batchIds[0] || null,
          accountId: scope.accountId,
          branchId: scope.branchId,
          type: "in",
          amount: quantity,
          source: "DISTRIBUSI PUSAT",
          isEditable: false,
        })
      }
    } catch (error) {
      const rollbackErrors: string[] = []
      if (stockApplied && branchItemId) {
        try {
          const rolledBack = await inventoryItem.updateOne(
            { _id: branchItemId, accountId: scope.accountId, branchId: scope.branchId },
            { $inc: { usageQty: -(quantity * transfer.conversionValue), stockQty: -quantity } }
          )
          if (rolledBack.matchedCount !== 1) throw new Error("stok inventory cabang tidak dapat dipulihkan")
        } catch (rollbackError) {
          rollbackErrors.push((rollbackError as Error).message)
        }
      }
      for (const batchId of batchIds) {
        try {
          await inventoryBatch.deleteOne({ _id: batchId, accountId: scope.accountId })
        } catch (rollbackError) {
          rollbackErrors.push((rollbackError as Error).message)
        }
      }
      try {
        const reverted = await StockTransfer.updateOne(
          { _id: transfer._id, status: "received", receivedBy: scope.actorId },
          {
            $set: {
              status: "sent",
              receivedQuantity: null,
              receiptNotes: "",
              receivedBy: "",
              receivedAt: null,
              batchReceiptAllocations: [],
            },
          }
        )
        if (reverted.matchedCount !== 1) rollbackErrors.push("status transfer tidak dapat dipulihkan")
      } catch (rollbackError) {
        rollbackErrors.push((rollbackError as Error).message)
      }
      if (rollbackErrors.length) {
        throw new Error(`Penerimaan gagal dan rekonsiliasi manual diperlukan: ${rollbackErrors.join("; ")}`)
      }
      throw error
    }

    await logAudit({
      accountId: scope.accountId,
      branchId: scope.branchId,
      actorType: "admin",
      actorId: scope.actorId,
      action: "stock.transfer_received",
      entity: "stock_transfer",
      entityId: String(transfer._id),
      details: {
        itemName: transfer.itemName,
        sentQuantity: transfer.sentQuantity,
        receivedQuantity: quantity,
        unit: transfer.stockUnit,
        notes,
        batchNumbers: batchReceiptAllocations.map((allocation) => allocation.batchNumber),
      },
    })

    return { success: true }
  } catch (error: unknown) {
    return { success: false, message: (error as Error).message }
  }
}

export async function getInventoryItemsAction(accountId: string) {
  const scope = await guardRead(accountId)
  if (!scope) return { success: false, message: UNAUTHORIZED.message, items: [] }
  accountId = scope
  await connectToDatabase()

  const filter: Record<string, unknown> = { accountId }
  const session = await resolveAdminScope(accountId)
  if (session && session.role !== "superadmin" && session.branchId) {
    filter.branchId = session.branchId
  }

  const items = await inventoryItem.find(filter).populate("branchId", "name").sort({ createdAt: -1 }).lean()

  return {
    success: true,
    items: JSON.parse(JSON.stringify(items))
  }
}

/**
 * Daftarkan item inventory cabang dari item Purchase. Nama, satuan, konversi,
 * dan HPP diambil dari PurchaseItem; cabang tidak bisa mengubah HPP sendiri.
 */
export async function addInventoryItemAction(
  purchaseItemId: string,
  accountId: string,
  branchId: string
) {
  try {
    const scope = await guardAdmin(accountId)
    if (!scope) return UNAUTHORIZED
    accountId = scope

    const session = await resolveAdminScope(accountId)
    if (!session) return UNAUTHORIZED
    if (session.role !== "superadmin") {
      if (!session.branchId) return { success: false, message: "Sesi cabang tidak valid." }
      branchId = session.branchId
    }
    if (!branchId) return { success: false, message: "Cabang wajib dipilih." }

    await connectToDatabase()

    const source: any = await PurchaseItem.findOne({ _id: purchaseItemId, accountId, isActive: true }).lean()
    if (!source) return { success: false, message: "Item purchase tidak ditemukan." }

    const existing = await inventoryItem.findOne({ accountId, branchId, purchaseItemId: source._id }).lean()
    if (existing) return { success: false, message: "Item ini sudah terdaftar di cabang tersebut." }

    const newItem = await inventoryItem.create({
      accountId,
      branchId,
      purchaseItemId: source._id,
      name: source.name,
      stockUnit: source.stockUnit,
      usageUnit: source.usageUnit,
      conversionValue: source.conversionValue,
      hasExpiry: source.hasExpiry,
      isContinuousWeight: source.isContinuousWeight,
      costPerUsageUnit: source.averageCostPerUsageUnit || 0,
      stockQty: 0,
      usageQty: 0,
    })
    return { success: true, data: JSON.parse(JSON.stringify(newItem)) }
  } catch (error: any) {
    return { success: false, message: error.message }
  }
}

export async function updateInventoryItemCostAction(_itemId: string, _accountId: string, _costPerUsageUnit: number) {
  return {
    success: false,
    message: "Harga pokok item inventory dikelola otomatis oleh module Purchase.",
  }
}

export async function updateStockAction(itemId: string, accountId: string, type: 'in' | 'out', amount: number, _expirationDateStr?: string, source?: string, isEditable: boolean = true) {
  try {
    const scope = await guardAdmin(accountId)
    if (!scope) return UNAUTHORIZED
    accountId = scope

    if (type === 'in') {
      return { success: false, message: "Stok masuk hanya melalui module Manage Stock oleh pusat." }
    }

    await connectToDatabase()

    if (amount <= 0) return { success: false, message: "Jumlah harus lebih dari 0" }

    const item = await inventoryItem.findOne({ _id: itemId, accountId })
    if (!item) return { success: false, message: "Item tidak ditemukan" }

    if (item.usageQty < amount) {
      return { success: false, message: "Stock tidak mencukupi" }
    }

    if (item.hasExpiry === false) {
      item.usageQty -= amount
    } else {
      // Stock Out - FEFO Strategy
      let remainingAmount = amount

      const activeBatches = await inventoryBatch.find({
        inventoryItemId: item._id,
        accountId,
        status: 'active'
      }).lean()

      activeBatches.sort((a, b) => {
        if (!a.expirationDate && !b.expirationDate) return 0
        if (!a.expirationDate) return 1
        if (!b.expirationDate) return -1
        return new Date(a.expirationDate).getTime() - new Date(b.expirationDate).getTime()
      })

      for (const batch of activeBatches) {
        if (remainingAmount <= 0) break
        const deductAmount = Math.min(batch.currentUsageQty, remainingAmount)
        remainingAmount -= deductAmount
        const newUsageQty = batch.currentUsageQty - deductAmount
        await inventoryBatch.updateOne(
          { _id: batch._id },
          {
            $set: {
              currentUsageQty: newUsageQty,
              status: newUsageQty <= 0 ? 'depleted' : 'active'
            }
          }
        )
      }

      item.usageQty -= amount
    }

    item.stockQty = item.usageQty / item.conversionValue

    await item.save()

    await inventoryTransaction.create({
      inventoryItemId: item._id,
      inventoryBatchId: null,
      accountId,
      branchId: item.branchId,
      type,
      amount,
      source: source || null,
      isEditable
    })

    const wasteReasons = ["expired", "spoiled", "damaged", "overproduction", "other"] as const
    const normalizedSource = (source || "").trim().toLowerCase()
    const reason = (wasteReasons as readonly string[]).includes(normalizedSource)
      ? (normalizedSource as (typeof wasteReasons)[number])
      : "other"

    await WasteLog.create({
      accountId,
      branchId: item.branchId || null,
      location: item.branchId ? "branch" : "central",
      inventoryItemId: item._id,
      itemName: item.name,
      quantity: amount,
      unit: item.usageUnit,
      reason,
      costAmount: amount * (item.costPerUsageUnit || 0),
      notes: source || "",
    })

    return { success: true, data: JSON.parse(JSON.stringify(item)) }
  }
  catch (error: any) {
    return { success: false, message: error.message }
  }
}

export async function getInventoryBatchesAction(itemId: string, accountId: string) {
  try {
    const scope = await guardRead(accountId)
    if (!scope) return { ...UNAUTHORIZED, data: [] }
    accountId = scope

    await connectToDatabase()
    const batches = await inventoryBatch.find({ inventoryItemId: itemId, accountId }).sort({ createdAt: -1 }).lean()

    return { success: true, data: JSON.parse(JSON.stringify(batches)) }
  } catch (error: any) {
    return { success: false, message: error.message }
  }
}

/** Atur batas minimum stok (dalam usageUnit) untuk peringatan stok menipis. */
export async function setReorderPointAction(itemId: string, accountId: string, reorderPoint: number) {
  try {
    const scope = await guardAdmin(accountId)
    if (!scope) return UNAUTHORIZED

    const value = Math.max(0, Number(reorderPoint) || 0)

    await connectToDatabase()
    const result = await inventoryItem.updateOne(
      { _id: itemId, accountId: scope },
      { $set: { reorderPoint: value } }
    )
    if (result.matchedCount === 0) return { success: false, message: "Bahan tidak ditemukan." }

    return { success: true, data: { reorderPoint: value } }
  } catch (error: any) {
    return { success: false, message: error.message }
  }
}

/** Tandai apakah bahan raw stock tersedia sebagai additional menu di cabangnya. */
export async function setAdditionalMenuAvailabilityAction(itemId: string, accountId: string, available: boolean) {
  try {
    const scope = await guardAdmin(accountId)
    if (!scope) return UNAUTHORIZED

    await connectToDatabase()
    const result = await inventoryItem.updateOne(
      { _id: itemId, accountId: scope },
      { $set: { availableAsAdditional: Boolean(available) } }
    )
    if (result.matchedCount === 0) return { success: false, message: "Bahan tidak ditemukan." }

    return { success: true, data: { availableAsAdditional: Boolean(available) } }
  } catch (error: any) {
    return { success: false, message: error.message }
  }
}

/** Bahan yang stoknya sudah menyentuh atau di bawah batas minimum. */
export async function getLowStockItemsAction(accountId: string, branchId?: string) {
  try {
    const scope = await guardAdmin(accountId)
    if (!scope) return { ...UNAUTHORIZED, data: [] }

    await connectToDatabase()
    const filter: Record<string, unknown> = {
      accountId: scope,
      reorderPoint: { $gt: 0 },
      $expr: { $lte: ["$usageQty", "$reorderPoint"] },
    }
    if (branchId) filter.branchId = branchId

    const items = await inventoryItem.find(filter).sort({ usageQty: 1 }).limit(20).lean()

    return { success: true, data: JSON.parse(JSON.stringify(items)) }
  } catch (error: any) {
    return { success: false, message: error.message, data: [] }
  }
}
