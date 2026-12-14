import { connectToDatabase } from "@/lib/mongodb"
import { inventoryItem } from "@/model/inventory-item"
import { inventoryBatch } from "@/model/inventory-batch"
import { inventoryTransaction } from "@/model/inventory-transaction"
import Menu from "@/model/menu"
import Recipe from "@/model/recipe"

export interface StockMovementInput {
  itemId: string
  accountId: string
  type: "in" | "out"
  amount: number
  expirationDateStr?: string
  source?: string
  isEditable?: boolean
}

// Mutasi stok tanpa guard sesi. Pemanggil wajib sudah memverifikasi sesi dan
// hak aksesnya sendiri (aksi admin lewat guardAdmin, alur pesanan staff lewat
// sesi staff + cabang).
export async function applyStockMovement({
  itemId,
  accountId,
  type,
  amount,
  expirationDateStr,
  source,
  isEditable = true,
}: StockMovementInput) {
  try {
    await connectToDatabase()

    if (amount <= 0) return { success: false as const, message: "Jumlah harus lebih dari 0" }

    const item = await inventoryItem.findOne({ _id: itemId, accountId })
    if (!item) return { success: false as const, message: "Item tidak ditemukan" }

    if (type === "out" && item.usageQty < amount) {
      return { success: false as const, message: "Stock tidak mencukupi" }
    }

    let createdBatch = null

    if (item.hasExpiry === false) {
      if (type === "in") {
        if (!source) return { success: false as const, message: "Sumber penerimaan wajib diisi untuk stok masuk" }
        item.usageQty += amount * item.conversionValue
      } else {
        item.usageQty -= amount
      }
    } else if (type === "in") {
      if (!source) return { success: false as const, message: "Sumber penerimaan wajib diisi untuk stok masuk" }
      const usageAmount = amount * item.conversionValue
      item.usageQty += usageAmount

      const batchNumber = `BATCH-${new Date().getTime().toString().slice(-6)}-${Math.floor(Math.random() * 1000)}`
      const expirationDate = expirationDateStr ? new Date(expirationDateStr) : null

      createdBatch = await inventoryBatch.create({
        inventoryItemId: item._id,
        accountId,
        branchId: item.branchId,
        batchNumber,
        expirationDate,
        initialUsageQty: usageAmount,
        currentUsageQty: usageAmount,
        status: "active",
      })
    } else {
      let remainingAmount = amount

      const activeBatches = await inventoryBatch
        .find({ inventoryItemId: item._id, accountId, status: "active" })
        .lean()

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
          { $set: { currentUsageQty: newUsageQty, status: newUsageQty <= 0 ? "depleted" : "active" } }
        )
      }

      item.usageQty -= amount
    }

    item.stockQty = item.usageQty / item.conversionValue
    await item.save()

    await inventoryTransaction.create({
      inventoryItemId: item._id,
      inventoryBatchId: createdBatch ? createdBatch._id : null,
      accountId,
      branchId: item.branchId,
      type,
      amount,
      source: source || null,
      isEditable,
    })

    return { success: true as const }
  } catch (error: unknown) {
    return { success: false as const, message: error instanceof Error ? error.message : "Gagal memproses stok" }
  }
}

/**
 * Potong stok secara atomik untuk kebutuhan pesanan.
 * Syarat kecukupan stok ada di dalam query update, sehingga aman dari
 * race condition antar kasir tanpa memerlukan replica set (transaksi).
 */
export async function deductStockAtomic({
  itemId,
  accountId,
  amount,
  source = "penjualan",
}: {
  itemId: string
  accountId: string
  amount: number
  source?: string
}): Promise<{ success: true } | { success: false; message: string }> {
  await connectToDatabase()
  if (amount <= 0) return { success: false, message: "Jumlah harus lebih dari 0" }

  const updated = await inventoryItem.findOneAndUpdate(
    { _id: itemId, accountId, usageQty: { $gte: amount } },
    { $inc: { usageQty: -amount } },
    { new: true }
  )
  if (!updated) return { success: false, message: "Stok tidak mencukupi" }

  if (updated.hasExpiry !== false) {
    const batches = await inventoryBatch
      .find({ inventoryItemId: updated._id, accountId, status: "active" })
      .sort({ expirationDate: 1 })
      .lean()
    let remaining = amount
    for (const batch of batches as any[]) {
      if (remaining <= 0) break
      const take = Math.min(batch.currentUsageQty, remaining)
      remaining -= take
      const nextQty = batch.currentUsageQty - take
      await inventoryBatch.updateOne(
        { _id: batch._id },
        { $set: { currentUsageQty: nextQty, status: nextQty <= 0 ? "depleted" : "active" } }
      )
    }
  }

  await inventoryItem.updateOne(
    { _id: updated._id },
    { $set: { stockQty: updated.usageQty / (updated.conversionValue || 1) } }
  )

  await inventoryTransaction.create({
    inventoryItemId: updated._id,
    inventoryBatchId: null,
    accountId,
    branchId: updated.branchId,
    type: "out",
    amount,
    source,
    isEditable: false,
  })

  return { success: true }
}

/** Kembalikan stok yang sudah dipotong (mis. aktivasi order gagal). */
export async function restoreStockAtomic({
  itemId,
  accountId,
  amount,
  source = "pembatalan",
}: {
  itemId: string
  accountId: string
  amount: number
  source?: string
}): Promise<void> {
  await connectToDatabase()
  if (amount <= 0) return
  const updated = await inventoryItem.findOneAndUpdate(
    { _id: itemId, accountId },
    { $inc: { usageQty: amount } },
    { new: true }
  )
  if (!updated) return
  await inventoryItem.updateOne(
    { _id: updated._id },
    { $set: { stockQty: updated.usageQty / (updated.conversionValue || 1) } }
  )
  await inventoryTransaction.create({
    inventoryItemId: updated._id,
    inventoryBatchId: null,
    accountId,
    branchId: updated.branchId,
    type: "in",
    amount,
    source,
    isEditable: false,
  })
}

/**
 * Tandai menu yang bahan bakunya habis agar tidak bisa dipesan.
 * Hanya mengubah ke tidak-tersedia; mengaktifkan kembali dilakukan admin
 * supaya toggle manual admin tidak tertimpa otomatis.
 */
export async function refreshMenuAvailability(
  accountId: string,
  branchId: string,
  inventoryItemIds: string[]
): Promise<void> {
  if (!inventoryItemIds.length) return
  await connectToDatabase()

  const depleted = await inventoryItem.find({
    _id: { $in: inventoryItemIds },
    accountId,
    usageQty: { $lte: 0 },
  }).lean()
  if (!depleted.length) return

  const recipes = await Recipe.find({
    accountId,
    branchId,
    "ingredients.inventoryItemId": { $in: depleted.map((d: any) => d._id) },
  }).lean()
  if (!recipes.length) return

  await Menu.updateMany(
    { accountId, branchId, recipeId: { $in: recipes.map((r: any) => r._id) } },
    { $set: { isAvailable: false } }
  )
}
