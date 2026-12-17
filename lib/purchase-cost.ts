export interface PurchaseCostInput {
  quantity: number
  unitPrice: number
  conversionValue: number
  previousUsageQty: number
  previousAverageCost: number
  isContinuousWeight: boolean
}

export interface PurchaseCostResult {
  totalCost: number
  usageQty: number
  costPerUsageUnit: number
  newAverageCost: number
  newUsageQty: number
}

export function validatePurchaseQuantity(quantity: number, isContinuousWeight: boolean): string | null {
  if (!Number.isFinite(quantity) || quantity <= 0) return "Jumlah pembelian harus lebih dari 0."
  if (!isContinuousWeight && !Number.isInteger(quantity)) {
    return "Item non-continuous weight harus berupa bilangan bulat."
  }
  return null
}

/**
 * Hitung total biaya pembelian dan harga pokok rata-rata (weighted average)
 * per satuan pakai. `unitPrice` adalah harga per satuan stok (stockUnit),
 * sehingga harga per satuan pakai = unitPrice / conversionValue.
 */
export function computePurchaseCost(input: PurchaseCostInput): PurchaseCostResult {
  const { quantity, unitPrice, conversionValue, isContinuousWeight } = input
  const error = validatePurchaseQuantity(quantity, isContinuousWeight)
  if (error) throw new Error(error)
  if (!Number.isFinite(unitPrice) || unitPrice < 0) throw new Error("Harga satuan tidak valid.")
  if (!Number.isFinite(conversionValue) || conversionValue < 1) throw new Error("Nilai konversi tidak valid.")

  const prevQty = Math.max(0, Number(input.previousUsageQty) || 0)
  const prevAvg = Math.max(0, Number(input.previousAverageCost) || 0)

  const usageQty = isContinuousWeight ? quantity * conversionValue : quantity
  const costPerUsageUnit = isContinuousWeight ? unitPrice / conversionValue : unitPrice
  const totalCost = quantity * unitPrice
  const newUsageQty = prevQty + usageQty
  const newAverageCost = newUsageQty > 0
    ? (prevQty * prevAvg + usageQty * costPerUsageUnit) / newUsageQty
    : costPerUsageUnit

  return { totalCost, usageQty, costPerUsageUnit, newAverageCost, newUsageQty }
}
