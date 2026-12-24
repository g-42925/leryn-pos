import { connectToDatabase } from "@/lib/mongodb"
import { inventoryItem } from "@/model/inventory-item"
import PreparedStock from "@/model/prepared-stock"
import PreparedIngredient from "@/model/prepared-ingredient"
import { computePreparedCostPerUsageUnit } from "@/lib/prepared-ingredient"

export interface AdditionalOption {
  source: "raw" | "prepared"
  id: string
  name: string
  price: number
  usageUnit: string
}

/**
 * Opsi tambahan untuk satu cabang:
 * - raw stock yang ditandai availableAsAdditional, harga = HPP per satuan pakai
 * - prepared stock cabang, harga = harga bahan siap pakai di prepared-ingredients
 */
export async function loadAdditionalOptions(accountId: string, branchId: string): Promise<AdditionalOption[]> {
  await connectToDatabase()

  const [rawItems, preparedStocks, preparedIngredients] = await Promise.all([
    inventoryItem.find({ accountId, branchId, availableAsAdditional: true }).lean() as Promise<any[]>,
    PreparedStock.find({ accountId, branchId }).lean() as Promise<any[]>,
    PreparedIngredient.find({ accountId }).lean() as Promise<any[]>,
  ])

  const ingredientById = new Map(preparedIngredients.map((i) => [String(i._id), i]))
  const options: AdditionalOption[] = []
  const seenNames = new Set<string>()

  for (const raw of rawItems) {
    const name = String(raw.name || "").trim()
    if (!name || seenNames.has(name)) continue
    seenNames.add(name)
    options.push({
      source: "raw",
      id: String(raw._id),
      name,
      price: Number(raw.costPerUsageUnit) || 0,
      usageUnit: String(raw.usageUnit || raw.stockUnit || ""),
    })
  }

  for (const stock of preparedStocks) {
    const ingredient = ingredientById.get(String(stock.preparedIngredientId))
    const name = String(ingredient?.name || stock.name || "").trim()
    if (!name || seenNames.has(name)) continue
    seenNames.add(name)
    options.push({
      source: "prepared",
      id: String(stock._id),
      name,
      price: ingredient ? computePreparedCostPerUsageUnit(ingredient.price) : Number(stock.costPerUsageUnit) || 0,
      usageUnit: String(stock.usageUnit || ""),
    })
  }

  return options
}
