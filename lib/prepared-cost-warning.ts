/** Peringatkan HPP di bawah bahan mentah, kecuali yield menghasilkan output >100%. */
export function isPreparedIngredientBelowRawCost(
  preparedCost: number,
  rawCost: number,
  yieldPercent?: number | null
): boolean {
  const prepared = Number(preparedCost)
  const raw = Number(rawCost)
  const yieldValue = Number(yieldPercent)
  const effectiveYield = Number.isFinite(yieldValue) && yieldValue > 0 ? yieldValue : 100

  return raw > 0 && prepared < raw && effectiveYield <= 100
}