"use server"

import { connectToDatabase } from "@/lib/mongodb"
import PreparedIngredient from "@/model/prepared-ingredient"
import PurchaseItem from "@/model/purchase-item"
import Recipe from "@/model/recipe"
import { guardAdmin, guardRead, UNAUTHORIZED } from "@/lib/action-guard"
import { getPreparedUnitDefaults } from "@/lib/prepared-ingredient"
import { isPreparedIngredientBelowRawCost } from "@/lib/prepared-cost-warning"

type PreparedIngredientInput = {
  name: string
  unit: string
  usageUnit?: string
  conversionValue?: number
  price: number
  yieldPercent?: number
  sourcePurchaseItemId?: string | null
}

function normalizeInput(input: PreparedIngredientInput) {
  const name = String(input.name || "").trim()
  const unit = String(input.unit || "").trim().toUpperCase()
  const defaults = getPreparedUnitDefaults(unit)
  const usageUnit = String(input.usageUnit || defaults?.usageUnit || "").trim().toUpperCase()
  const conversionValue = Number(input.conversionValue ?? defaults?.conversionValue)
  const price = Number(input.price)
  const yieldPercent = input.yieldPercent === undefined || input.yieldPercent === null
    ? 100
    : Number(input.yieldPercent)
  const sourcePurchaseItemId = String(input.sourcePurchaseItemId || "").trim() || null

  if (!name) return { error: "Nama bahan siap pakai wajib diisi." }
  if (!unit) return { error: "Satuan stok wajib diisi." }
  if (!usageUnit) return { error: "Satuan pakai wajib diisi." }
  if (!Number.isFinite(conversionValue) || conversionValue <= 0) {
    return { error: "Faktor konversi harus lebih dari 0." }
  }
  if (!Number.isFinite(price) || price < 0) {
    return { error: "Harga harus valid dan tidak negatif." }
  }
  if (!Number.isFinite(yieldPercent) || yieldPercent <= 0) {
    return { error: "Yield harus lebih dari 0%." }
  }
  if (sourcePurchaseItemId && !/^[a-f0-9]{24}$/i.test(sourcePurchaseItemId)) {
    return { error: "Bahan mentah acuan tidak valid." }
  }

  return { data: { name, unit, usageUnit, conversionValue, price, yieldPercent, sourcePurchaseItemId } }
}

/** Item purchase aktif untuk referensi HPP bahan mentah saat ini. */
export async function getPurchaseReferenceOptionsAction(accountId: string) {
  try {
    const scope = await guardRead(accountId)
    if (!scope) return { ...UNAUTHORIZED, data: [] }
    accountId = scope

    await connectToDatabase()
    const items = await PurchaseItem.find({ accountId, isActive: { $ne: false } })
      .sort({ name: 1 })
      .select("name usageUnit stockUnit averageCostPerUsageUnit")
      .lean()
    return { success: true, data: JSON.parse(JSON.stringify(items)) }
  } catch (error: any) {
    return { success: false, message: error.message, data: [] }
  }
}

export async function getPreparedIngredientsAction(accountId: string) {
  try {
    const scope = await guardRead(accountId)
    if (!scope) return { ...UNAUTHORIZED, data: [] }
    accountId = scope

    await connectToDatabase()
    const items = await PreparedIngredient.find({ accountId })
      .sort({ name: 1 })
      .populate({ path: "sourcePurchaseItemId", model: PurchaseItem, select: "name usageUnit averageCostPerUsageUnit" })
      .lean()
    const data = (items as any[]).map((item) => {
      const rawCostPerUsageUnit = Number(item.sourcePurchaseItemId?.averageCostPerUsageUnit) || 0
      const preparedCostPerUsageUnit = Number(item.price) || 0
      return {
        ...item,
        rawCostPerUsageUnit,
        belowRawCost: isPreparedIngredientBelowRawCost(
          preparedCostPerUsageUnit,
          rawCostPerUsageUnit,
          item.yieldPercent
        ),
        sourcePurchaseItemId: item.sourcePurchaseItemId ? String(item.sourcePurchaseItemId._id ?? item.sourcePurchaseItemId) : null,
        sourcePurchaseItem: item.sourcePurchaseItemId && item.sourcePurchaseItemId.name
          ? {
              _id: String(item.sourcePurchaseItemId._id),
              name: item.sourcePurchaseItemId.name,
              usageUnit: item.sourcePurchaseItemId.usageUnit,
              averageCostPerUsageUnit: rawCostPerUsageUnit,
            }
          : null,
      }
    })
    return { success: true, data: JSON.parse(JSON.stringify(data)) }
  } catch (error: any) {
    return { success: false, message: error.message, data: [] }
  }
}

export async function addPreparedIngredientAction(accountId: string, input: PreparedIngredientInput) {
  try {
    const scope = await guardAdmin(accountId)
    if (!scope) return UNAUTHORIZED
    accountId = scope

    const normalized = normalizeInput(input)
    if ("error" in normalized) return { success: false, message: normalized.error }

    await connectToDatabase()
    if (normalized.data.sourcePurchaseItemId) {
      const sourceExists = await PurchaseItem.exists({
        _id: normalized.data.sourcePurchaseItemId,
        accountId,
      })
      if (!sourceExists) return { success: false, message: "Bahan mentah acuan tidak ditemukan." }
    }
    const created = await PreparedIngredient.create({ accountId, ...normalized.data })
    return { success: true, data: JSON.parse(JSON.stringify(created)) }
  } catch (error: any) {
    if (error.code === 11000) {
      return { success: false, message: "Nama bahan siap pakai tersebut sudah ada." }
    }
    return { success: false, message: error.message }
  }
}

export async function updatePreparedIngredientAction(
  accountId: string,
  itemId: string,
  input: PreparedIngredientInput
) {
  try {
    const scope = await guardAdmin(accountId)
    if (!scope) return UNAUTHORIZED
    accountId = scope

    const normalized = normalizeInput(input)
    if ("error" in normalized) return { success: false, message: normalized.error }

    await connectToDatabase()
    if (normalized.data.sourcePurchaseItemId) {
      const sourceExists = await PurchaseItem.exists({
        _id: normalized.data.sourcePurchaseItemId,
        accountId,
      })
      if (!sourceExists) return { success: false, message: "Bahan mentah acuan tidak ditemukan." }
    }
    const updated = await PreparedIngredient.findOneAndUpdate(
      { _id: itemId, accountId },
      normalized.data,
      { new: true }
    )
    if (!updated) return { success: false, message: "Bahan siap pakai tidak ditemukan." }
    return { success: true, data: JSON.parse(JSON.stringify(updated)) }
  } catch (error: any) {
    if (error.code === 11000) {
      return { success: false, message: "Nama bahan siap pakai tersebut sudah ada." }
    }
    return { success: false, message: error.message }
  }
}

export async function deletePreparedIngredientAction(accountId: string, itemId: string) {
  try {
    const scope = await guardAdmin(accountId)
    if (!scope) return UNAUTHORIZED
    accountId = scope

    await connectToDatabase()
    const usedByRecipe = await Recipe.findOne({ accountId, "ingredients.inventoryItemId": itemId })
      .select("name")
      .lean()
    if (usedByRecipe) {
      return {
        success: false,
        message: `Bahan ini masih dipakai di resep "${(usedByRecipe as any).name}". Hapus dari resep terlebih dahulu.`,
      }
    }

    const deleted = await PreparedIngredient.findOneAndDelete({ _id: itemId, accountId })
    if (!deleted) return { success: false, message: "Bahan siap pakai tidak ditemukan." }
    return { success: true }
  } catch (error: any) {
    return { success: false, message: error.message }
  }
}
