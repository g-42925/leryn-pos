import { connectToDatabase } from "@/lib/mongodb"
import { inventoryItem } from "@/model/inventory-item"
import PreparedStock from "@/model/prepared-stock"
import PreparedIngredient from "@/model/prepared-ingredient"
import { computePreparedCostPerUsageUnit } from "@/lib/prepared-ingredient"
import { deductStockAtomic, restoreStockAtomic } from "@/lib/inventory"
import { formatQuantity } from "@/lib/quantity-format"

export interface AdditionalOption {
  source: "raw" | "prepared"
  id: string
  name: string
  price: number
  usageUnit: string
  stockUnit: string
  conversionValue: number
  availableQty: number
}

/**
 * Opsi tambahan untuk satu cabang:
 * - raw stock yang ditandai availableAsAdditional, harga = HPP per satuan pakai
 * - prepared stock cabang yang ditandai availableAsAdditional, harga = harga bahan siap pakai di prepared-ingredients
 */
export async function loadAdditionalOptions(accountId: string, branchId: string): Promise<AdditionalOption[]> {
  await connectToDatabase()

  const [rawItems, preparedStocks, preparedIngredients] = await Promise.all([
    inventoryItem.find({ accountId, branchId, availableAsAdditional: true }).lean() as Promise<any[]>,
    PreparedStock.find({ accountId, branchId, availableAsAdditional: true }).lean() as Promise<any[]>,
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
      stockUnit: String(raw.stockUnit || raw.usageUnit || ""),
      conversionValue: Number(raw.conversionValue) || 1,
      availableQty: Math.max(0, Math.floor(Number(raw.usageQty) || 0)),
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
      stockUnit: String(stock.stockUnit || stock.usageUnit || ""),
      conversionValue: Number(stock.conversionValue) || 1,
      availableQty: Math.max(0, Math.floor(Number(stock.usageQty) || 0)),
    })
  }

  return options
}

/** Total pemakaian tiap opsi tambahan (per nama) dari daftar item pesanan. */
export function additionalRequirementsFromItems(items: any[]): Record<string, number> {
  const requirements: Record<string, number> = {}
  for (const item of items || []) {
    const itemQty = Math.max(1, Math.floor(Number(item.quantity) || 1))
    for (const add of item.additionals || []) {
      const name = String(add?.name || "").trim()
      if (!name) continue
      const qty = Math.max(1, Math.floor(Number(add?.quantity) || 1))
      requirements[name] = (requirements[name] || 0) + qty * itemQty
    }
  }
  return requirements
}

export function mergeRequirements(target: Record<string, number>, source: Record<string, number>) {
  for (const [name, qty] of Object.entries(source)) {
    target[name] = (target[name] || 0) + qty
  }
  return target
}

async function deductOptionStock(option: AdditionalOption, accountId: string, amount: number, source: string) {
  if (option.source === "raw") {
    return deductStockAtomic({ itemId: option.id, accountId, amount, source })
  }
  const updated = await PreparedStock.findOneAndUpdate(
    { _id: option.id, accountId, usageQty: { $gte: amount } },
    { $inc: { usageQty: -amount } },
    { new: true }
  )
  if (!updated) return { success: false as const, message: "Stok tidak mencukupi" }
  const conversion = Number(updated.conversionValue) || 1
  await PreparedStock.updateOne(
    { _id: updated._id },
    { $set: { stockQty: (Number(updated.usageQty) || 0) / conversion } }
  )
  return { success: true as const }
}

async function restoreOptionStock(option: AdditionalOption, accountId: string, amount: number, source?: string) {
  if (option.source === "raw") {
    return restoreStockAtomic({ itemId: option.id, accountId, amount, source })
  }
  const updated = await PreparedStock.findOneAndUpdate(
    { _id: option.id, accountId },
    { $inc: { usageQty: amount } },
    { new: true }
  )
  if (updated) {
    const conversion = Number(updated.conversionValue) || 1
    await PreparedStock.updateOne(
      { _id: updated._id },
      { $set: { stockQty: (Number(updated.usageQty) || 0) / conversion } }
    )
  }
  return { success: true as const }
}

export async function deductAdditionalRequirements(
  accountId: string,
  branchId: string,
  requirements: Record<string, number>,
  source = "penjualan"
): Promise<{ success: true } | { success: false; message: string }> {
  const options = await loadAdditionalOptions(accountId, branchId)
  const byName = new Map(options.map((o) => [o.name, o]))
  const deducted: { option: AdditionalOption; amount: number }[] = []

  for (const [name, amount] of Object.entries(requirements)) {
    if (amount <= 0) continue
    const option = byName.get(name)
    if (!option) {
      for (const d of deducted) await restoreOptionStock(d.option, accountId, d.amount, source)
      return { success: false, message: `Tambahan "${name}" tidak tersedia lagi.` }
    }
    const res = await deductOptionStock(option, accountId, amount, source)
    if (!res.success) {
      for (const d of deducted) await restoreOptionStock(d.option, accountId, d.amount, source)
      return {
        success: false,
        message: `Stok tambahan "${name}" tidak mencukupi (tersedia ${formatQuantity(option.availableQty, option)}).`,
      }
    }
    deducted.push({ option, amount })
  }
  return { success: true }
}

export async function restoreAdditionalRequirements(
  accountId: string,
  branchId: string,
  requirements: Record<string, number>,
  source?: string
) {
  const options = await loadAdditionalOptions(accountId, branchId)
  const byName = new Map(options.map((o) => [o.name, o]))
  for (const [name, amount] of Object.entries(requirements)) {
    if (amount <= 0) continue
    const option = byName.get(name)
    if (!option) continue
    await restoreOptionStock(option, accountId, amount, source)
  }
}
