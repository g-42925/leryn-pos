import { PREDEFINED_CONVERSIONS } from "./unit-conversions"

const SAME_UNIT_FACTOR_ONE = ["PCS", "PACK", "BOX", "UNIT", "PORSI"]

/** Default satuan pakai & faktor konversi untuk satuan stok yang sudah pasti. */
export function getPreparedUnitDefaults(
  unit: string
): { usageUnit: string; conversionValue: number } | null {
  const normalized = String(unit || "").trim().toUpperCase()
  if (PREDEFINED_CONVERSIONS[normalized]) {
    return {
      usageUnit: PREDEFINED_CONVERSIONS[normalized].usageUnit,
      conversionValue: PREDEFINED_CONVERSIONS[normalized].factor,
    }
  }
  if (SAME_UNIT_FACTOR_ONE.includes(normalized)) {
    return { usageUnit: normalized, conversionValue: 1 }
  }
  return null
}

/** HPP per satuan pakai: price sudah dalam satuan pakai (mis. Rp300 per gram). */
export function computePreparedCostPerUsageUnit(price: number): number {
  const p = Number(price)
  if (!Number.isFinite(p) || p < 0) return 0
  return p
}

/** Biaya bahan siap pakai untuk sejumlah quantity dalam satuan pakai. */
export function computePreparedIngredientCost(
  price: number,
  quantity: number
): number {
  const qty = Number(quantity)
  if (!Number.isFinite(qty) || qty < 0) return 0
  return computePreparedCostPerUsageUnit(price) * qty
}
