export interface CentralBatchCandidate {
  _id: string | { toString(): string }
  batchNumber: string
  currentUsageQty: number
  expirationDate?: Date | string | null
  receivedAt?: Date | string | null
}

export interface CentralBatchAllocation {
  centralStockBatchId: string
  batchNumber: string
  usageQuantity: number
  stockQuantity: number
  expirationDate: Date | string | null
}

function timestamp(value?: Date | string | null): number {
  if (!value) return Number.POSITIVE_INFINITY
  const parsed = new Date(value).getTime()
  return Number.isNaN(parsed) ? Number.POSITIVE_INFINITY : parsed
}

export function planCentralBatchAllocation(
  batches: CentralBatchCandidate[],
  requestedUsageQty: number,
  conversionValue: number
): CentralBatchAllocation[] | null {
  if (!Number.isFinite(requestedUsageQty) || requestedUsageQty <= 0 ||
      !Number.isFinite(conversionValue) || conversionValue < 1) {
    return null
  }

  const sorted = [...batches]
    .filter((batch) => Number(batch.currentUsageQty) > 0)
    .sort((a, b) =>
      timestamp(a.expirationDate) - timestamp(b.expirationDate) ||
      timestamp(a.receivedAt) - timestamp(b.receivedAt)
    )
  const availableUsageQty = sorted.reduce((total, batch) => total + Number(batch.currentUsageQty), 0)
  if (availableUsageQty + 1e-9 < requestedUsageQty) return null

  let remaining = requestedUsageQty
  const allocations: CentralBatchAllocation[] = []
  for (const batch of sorted) {
    if (remaining <= 1e-9) break
    const usageQuantity = Math.min(Number(batch.currentUsageQty), remaining)
    if (usageQuantity <= 0) continue
    allocations.push({
      centralStockBatchId: String(batch._id),
      batchNumber: batch.batchNumber,
      usageQuantity,
      stockQuantity: usageQuantity / conversionValue,
      expirationDate: batch.expirationDate || null,
    })
    remaining -= usageQuantity
  }
  return remaining <= 1e-9 ? allocations : null
}

export function planCentralBatchUndo(
  allocations: Array<{ centralStockBatchId: string; batchNumber: string; usageQuantity: number }>,
  alreadyUndoneUsageQty: number,
  undoUsageQty: number
): Array<{ centralStockBatchId: string; batchNumber: string; usageQuantity: number }> | null {
  if (!Number.isFinite(alreadyUndoneUsageQty) || alreadyUndoneUsageQty < 0 ||
      !Number.isFinite(undoUsageQty) || undoUsageQty <= 0) {
    return null
  }

  let skip = alreadyUndoneUsageQty
  let remaining = undoUsageQty
  const result: Array<{ centralStockBatchId: string; batchNumber: string; usageQuantity: number }> = []
  for (const allocation of allocations) {
    const allocated = Number(allocation.usageQuantity)
    if (skip >= allocated) {
      skip -= allocated
      continue
    }
    const available = allocated - skip
    skip = 0
    const usageQuantity = Math.min(available, remaining)
    if (usageQuantity > 0) {
      result.push({
        centralStockBatchId: allocation.centralStockBatchId,
        batchNumber: allocation.batchNumber,
        usageQuantity,
      })
      remaining -= usageQuantity
    }
    if (remaining <= 1e-9) return result
  }
  return null
}
