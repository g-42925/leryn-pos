import { connectToDatabase } from "@/lib/mongodb"
import { inventoryItem } from "@/model/inventory-item"
import { inventoryBatch } from "@/model/inventory-batch"
import { inventoryTransaction } from "@/model/inventory-transaction"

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
