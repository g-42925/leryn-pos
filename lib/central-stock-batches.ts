import CentralStockBatch from "@/model/central-stock-batch"
import { planCentralBatchAllocation } from "@/lib/central-batch-allocation"

interface CentralItemForBatches {
  _id: { toString(): string }
  name: string
  stockUnit: string
  usageUnit: string
  conversionValue: number
  centralUsageQty: number
  lastPurchaseAt?: Date | null
  createdAt?: Date
}

export async function ensureCentralBatchCoverage(
  accountId: string,
  item: CentralItemForBatches
): Promise<void> {
  const itemId = item._id
  const batches = await CentralStockBatch.find({ accountId, purchaseItemId: itemId }).select("currentUsageQty").lean()
  const trackedUsageQty = batches.reduce((sum: number, batch: { currentUsageQty?: number }) =>
    sum + Number(batch.currentUsageQty || 0), 0)
  const missingUsageQty = Number(item.centralUsageQty || 0) - trackedUsageQty
  if (missingUsageQty <= 1e-9) return

  const legacyBatch = await CentralStockBatch.findOneAndUpdate(
    { accountId, purchaseItemId: itemId, originType: "legacy" },
    {
      $setOnInsert: {
        accountId,
        purchaseItemId: itemId,
        itemName: item.name,
        stockUnit: item.stockUnit,
        usageUnit: item.usageUnit,
        conversionValue: item.conversionValue,
        originType: "legacy",
        batchNumber: `LEGACY-${itemId.toString().slice(-8).toUpperCase()}`,
        costPerUsageUnit: 0,
        expirationDate: null,
        receivedAt: item.lastPurchaseAt || item.createdAt || new Date(),
        receivedBy: "",
      },
      $inc: {
        receivedStockQty: missingUsageQty / item.conversionValue,
        receivedUsageQty: missingUsageQty,
        currentUsageQty: missingUsageQty,
      },
      $set: { status: "active" },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  )
  if (!legacyBatch) throw new Error(`Stok lama item ${item.name} gagal dilacak sebagai batch legacy.`)
}

export async function consumeCentralBatches(
  accountId: string,
  item: CentralItemForBatches,
  usageQuantity: number
) {
  await ensureCentralBatchCoverage(accountId, item)
  const batches = await CentralStockBatch.find({
    accountId,
    purchaseItemId: item._id,
    status: "active",
    currentUsageQty: { $gt: 0 },
  })
    .sort({ expirationDate: 1, receivedAt: 1, _id: 1 })
    .lean()
  const allocations = planCentralBatchAllocation(batches, usageQuantity, item.conversionValue)
  if (!allocations) throw new Error("Batch stok pusat tidak mencukupi untuk memenuhi jumlah yang diminta.")

  const consumed: typeof allocations = []
  for (const allocation of allocations) {
    const updated = await CentralStockBatch.findOneAndUpdate(
      {
        _id: allocation.centralStockBatchId,
        accountId,
        purchaseItemId: item._id,
        status: "active",
        $expr: { $gte: ["$currentUsageQty", allocation.usageQuantity] },
      },
      [
        {
          $set: {
            currentUsageQty: { $subtract: ["$currentUsageQty", allocation.usageQuantity] },
            status: {
              $cond: [
                { $lte: [{ $subtract: ["$currentUsageQty", allocation.usageQuantity] }, 1e-9] },
                "depleted",
                "active",
              ],
            },
          },
        },
      ],
      { new: true, updatePipeline: true }
    )
    if (!updated) {
      await restoreCentralBatchAllocations(accountId, consumed)
      throw new Error("Stok batch berubah saat diproses. Muat ulang dan coba lagi.")
    }
    consumed.push(allocation)
  }

  return allocations.map((allocation) => {
    const batch = batches.find((candidate: {
      _id: unknown
      purchaseId?: unknown
      purchaseOrderId?: unknown
      poNumber?: string
      receivedAt?: Date | null
    }) =>
      String(candidate._id) === allocation.centralStockBatchId)
    return {
      ...allocation,
      purchaseId: batch?.purchaseId || null,
      purchaseOrderId: batch?.purchaseOrderId || null,
      poNumber: batch?.poNumber || "",
      receivedAt: batch?.receivedAt || null,
    }
  })
}

export async function restoreCentralBatchAllocations(
  accountId: string,
  allocations: Array<{ centralStockBatchId: string; usageQuantity: number }>
): Promise<void> {
  const restoredAllocations: Array<{ centralStockBatchId: string; usageQuantity: number }> = []
  for (const allocation of allocations) {
    const result = await CentralStockBatch.updateOne(
      { _id: allocation.centralStockBatchId, accountId },
      { $inc: { currentUsageQty: allocation.usageQuantity }, $set: { status: "active" } }
    )
    if (result.matchedCount !== 1) {
      for (const applied of restoredAllocations) {
        const rolledBack = await CentralStockBatch.updateOne(
          { _id: applied.centralStockBatchId, accountId },
          { $inc: { currentUsageQty: -applied.usageQuantity } }
        )
        if (rolledBack.matchedCount !== 1) {
          throw new Error(`Pemulihan parsial gagal dibatalkan untuk batch ${applied.centralStockBatchId}.`)
        }
      }
      throw new Error(`Batch ${allocation.centralStockBatchId} tidak ditemukan saat pemulihan stok.`)
    }
    restoredAllocations.push(allocation)
  }
}
