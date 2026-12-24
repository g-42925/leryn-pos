"use server"

import { connectToDatabase } from "@/lib/mongodb"
import { inventoryItem } from "@/model/inventory-item"
import { inventoryBatch } from "@/model/inventory-batch"
import { inventoryTransaction } from "@/model/inventory-transaction"
import { guardAdmin, guardRead, UNAUTHORIZED } from "@/lib/action-guard"
import PurchaseItem from "@/model/purchase-item"
import WasteLog from "@/model/waste-log"
import { resolveAdminScope } from "@/lib/auth"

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
    const batches = await inventoryBatch.find({ inventoryItemId: itemId, accountId, status: 'active' }).sort({ createdAt: -1 }).lean()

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
