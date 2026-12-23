export type RecipeIngredientInput = {
  inventoryItemId?: unknown
  quantity?: unknown
}

export type RecipeCostItem = {
  name?: string
  usageUnit?: string
  costPerUsageUnit?: unknown
}

export type RecipeCostRow = {
  name: string
  quantity: number
  usageUnit: string
  unitCost: number
  lineCost: number
}

export type RecipeCost = {
  totalCost: number
  breakdown: RecipeCostRow[]
  missingCost: string[]
}

/** HPP per porsi untuk satu resep: jumlah bahan x costPerUsageUnit tiap bahan. */
export function computeRecipeCost(
  ingredients: RecipeIngredientInput[],
  itemById: Map<string, RecipeCostItem>
): RecipeCost {
  let totalCost = 0
  const missingCost: string[] = []
  const breakdown = (ingredients || []).map((ing) => {
    const item = itemById.get(String(ing.inventoryItemId))
    const unitCost = Number(item?.costPerUsageUnit) || 0
    const quantity = Number(ing.quantity) || 0
    const lineCost = quantity * unitCost
    totalCost += lineCost
    if (item && !unitCost && item.name) missingCost.push(item.name)
    return {
      name: item?.name || "Bahan tidak ditemukan",
      quantity,
      usageUnit: item?.usageUnit || "",
      unitCost,
      lineCost,
    }
  })

  return {
    totalCost: Math.round(totalCost * 100) / 100,
    breakdown,
    missingCost,
  }
}

/** Harga jual di bawah modal resep (hanya jika modal sudah terhitung). */
export function isPriceBelowCost(price: unknown, totalCost: unknown): boolean {
  const p = Number(price)
  const c = Number(totalCost)
  return Number.isFinite(p) && Number.isFinite(c) && c > 0 && p < c
}
