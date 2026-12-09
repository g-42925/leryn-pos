"use server"

import { connectToDatabase } from "@/lib/mongodb"
import { inventoryTransaction } from "@/model/inventory-transaction"
import { inventoryItem } from "@/model/inventory-item"
import { inventoryBatch } from "@/model/inventory-batch"
import { guardAdmin, UNAUTHORIZED } from "@/lib/action-guard"

export async function getInventoryTransactionsAction(accountId: string, filterType?: 'in' | 'out') {
  try {
    if (!(await guardAdmin(accountId))) return { ...UNAUTHORIZED, data: [] }
    await connectToDatabase()

    const query: Record<string, unknown> = { accountId }
    if (filterType) {
      query.type = filterType
    }

    const transactions = await inventoryTransaction.find(query)
      .populate({ path: 'inventoryItemId', select: 'name stockUnit usageUnit isContinuousWeight' })
      .sort({ date: -1, createdAt: -1 })
      .lean()

    return { success: true, data: JSON.parse(JSON.stringify(transactions)) }
  } catch (error: any) {
    return { success: false, message: error.message }
  }
}

export async function updateInventoryTransactionAction(transactionId: string, accountId: string, newAmount: number, newSource: string) {
  try {
    if (!(await guardAdmin(accountId))) return UNAUTHORIZED
    await connectToDatabase()

    if (newAmount <= 0) return { success: false, message: "Jumlah harus lebih dari 0" }

    const transaction = await inventoryTransaction.findOne({ _id: transactionId, accountId })
    if (!transaction) return { success: false, message: "Transaksi tidak ditemukan" }

    // Riwayat penjualan dibuat oleh sistem dan tidak boleh diedit manual.
    if (transaction.isEditable === false) {
      return { success: false, message: "Transaksi ini tercatat otomatis dari penjualan dan tidak bisa diedit." }
    }

    const item = await inventoryItem.findOne({ _id: transaction.inventoryItemId, accountId })
    if (!item) return { success: false, message: "Item inventory tidak ditemukan" }

    const amountDelta = newAmount - transaction.amount
    // For 'in': usageDelta positive = more stock added. For 'out': usageDelta positive = more stock removed.
    // To adjust item.usageQty: for 'in' add usageDelta, for 'out' subtract usageDelta (more out = less remaining).
    const usageDelta = amountDelta * item.conversionValue

    if (transaction.type === 'in') {
      if (!newSource.trim()) {
        return { success: false, message: "Sumber penerimaan wajib diisi" }
      }

      if (transaction.inventoryBatchId) {
        const batch = await inventoryBatch.findOne({ _id: transaction.inventoryBatchId, accountId })
        if (!batch) return { success: false, message: "Batch untuk transaksi ini tidak ditemukan" }

        const usedQty = batch.initialUsageQty - batch.currentUsageQty
        const newInitialUsageQty = newAmount * item.conversionValue

        if (newInitialUsageQty < usedQty) {
          const usedInStockUnit = (usedQty / item.conversionValue).toFixed(item.isContinuousWeight ? 2 : 0)
          return {
            success: false,
            message: `Stok dari penerimaan ini sudah terpakai sebanyak ${usedInStockUnit} ${item.stockUnit}. Kuantitas penerimaan tidak boleh kurang dari yang sudah terpakai.`
          }
        }

        batch.initialUsageQty += usageDelta
        batch.currentUsageQty += usageDelta
        if (batch.currentUsageQty > 0 && batch.status === 'depleted') {
          batch.status = 'active'
        } else if (batch.currentUsageQty <= 0) {
          batch.status = 'depleted'
        }
        await batch.save()
      } else {
        // No expiry — just ensure total won't go negative
        if (item.usageQty + usageDelta < 0) {
          return { success: false, message: "Perubahan kuantitas ini akan mengakibatkan stok barang menjadi negatif." }
        }
      }

      item.usageQty += usageDelta

    } else {
      // Stock Out: amountDelta > 0 means more stock removed, negative means less removed (restoring stock)
      // item.usageQty -= usageDelta (because more out = less remaining)
      const newUsageQty = item.usageQty - usageDelta
      if (newUsageQty < 0) {
        return { success: false, message: "Perubahan jumlah pengeluaran ini akan mengakibatkan stok barang menjadi negatif." }
      }
      item.usageQty = newUsageQty
    }

    item.stockQty = item.usageQty / item.conversionValue
    await item.save()

    transaction.amount = newAmount
    transaction.source = newSource || null
    await transaction.save()

    return { success: true, message: "Transaksi berhasil diperbarui" }
  } catch (error: any) {
    return { success: false, message: error.message }
  }
}
