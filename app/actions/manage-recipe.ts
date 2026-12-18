"use server"

import { connectToDatabase } from "@/lib/mongodb"
import Recipe from "@/model/recipe"
import { inventoryItem as InventoryItem } from "@/model/inventory-item"
import PurchaseItem from "@/model/purchase-item"
import PreparedIngredient from "@/model/prepared-ingredient"
import { computePreparedCostPerUsageUnit } from "@/lib/prepared-ingredient"
import { guardAdmin, UNAUTHORIZED } from "@/lib/action-guard"
import { resolveAdminScope } from "@/lib/auth"

export async function getRecipesAction(accountId: string) {
  try {
    if (!(await guardAdmin(accountId))) return { ...UNAUTHORIZED, data: [] }
    await connectToDatabase()
    const recipes = await Recipe.find({ accountId }).sort({ createdAt: -1 }).lean()
    return { success: true, data: JSON.parse(JSON.stringify(recipes)) }
  } catch (error: any) {
    return { success: false, message: error.message, data: [] }
  }
}

export async function getRecipeInventoryItemsAction(accountId: string) {
  try {
    if (!(await guardAdmin(accountId))) return { ...UNAUTHORIZED, data: [] }
    await connectToDatabase()

    const filter: Record<string, unknown> = { accountId }
    const session = await resolveAdminScope(accountId)
    if (session && session.role !== "superadmin" && session.branchId) {
      filter.branchId = session.branchId
    }

    const [purchaseItems, inventoryItems, preparedItems] = await Promise.all([
      PurchaseItem.find({ accountId, isActive: true }).sort({ name: 1 }).lean(),
      InventoryItem.find(filter).sort({ name: 1 }).lean(),
      PreparedIngredient.find({ accountId }).sort({ name: 1 }).lean(),
    ])

    const options = [
      ...(purchaseItems as any[]).map((item) => ({
        ...item,
        usageUnit: item.usageUnit || item.stockUnit,
        costPerUsageUnit: Number(item.averageCostPerUsageUnit) || 0,
        source: "purchase",
      })),
      ...(inventoryItems as any[])
        .filter((item) => !item.purchaseItemId)
        .map((item) => ({ ...item, source: "inventory" })),
      ...(preparedItems as any[]).map((item) => ({
        ...item,
        stockUnit: item.unit,
        costPerUsageUnit: computePreparedCostPerUsageUnit(item.price),
        source: "prepared",
      })),
    ].sort((a, b) => String(a.name).localeCompare(String(b.name)))

    return { success: true, data: JSON.parse(JSON.stringify(options)) }
  } catch (error: any) {
    return { success: false, message: error.message, data: [] }
  }
}

// Used by purchase-order and waste pages, which are still branch-scoped.
export async function getBranchInventoryItemsAction(branchId: string, accountId: string) {
  try {
    if (!(await guardAdmin(accountId))) return { ...UNAUTHORIZED, data: [] }
    await connectToDatabase()
    const items = await InventoryItem.find({ branchId, accountId }).sort({ name: 1 }).lean()
    return { success: true, data: JSON.parse(JSON.stringify(items)) }
  } catch (error: any) {
    return { success: false, message: error.message, data: [] }
  }
}

export async function addRecipeAction(accountId: string, name: string, ingredients: { inventoryItemId: string, quantity: number }[]) {
  try {
    if (!(await guardAdmin(accountId))) return UNAUTHORIZED
    await connectToDatabase()

    if (!ingredients || ingredients.length === 0) {
      return { success: false, message: "Bahan baku minimal 1" }
    }
    if (!name?.trim()) {
      return { success: false, message: "Nama resep wajib diisi." }
    }
    if (ingredients.some((ing) => !Number.isFinite(ing.quantity) || ing.quantity <= 0)) {
      return { success: false, message: "Jumlah bahan harus lebih dari 0." }
    }

    const newRecipe = await Recipe.create({
      accountId,
      name: name.trim(),
      ingredients
    })

    return { success: true, data: JSON.parse(JSON.stringify(newRecipe)) }
  } catch (error: any) {
    return { success: false, message: error.message }
  }
}

export async function editRecipeAction(recipeId: string, accountId: string, name: string, ingredients: { inventoryItemId: string, quantity: number, itemName?: string }[]) {
  try {
    if (!(await guardAdmin(accountId))) return UNAUTHORIZED
    await connectToDatabase()

    if (!ingredients || ingredients.length === 0) {
      return { success: false, message: "Bahan baku minimal 1" }
    }
    if (!name?.trim()) {
      return { success: false, message: "Nama resep wajib diisi." }
    }
    if (ingredients.some((ing) => !Number.isFinite(ing.quantity) || ing.quantity <= 0)) {
      return { success: false, message: "Jumlah bahan harus lebih dari 0." }
    }

    const cleanedIngredients = ingredients.map(inv => ({
      inventoryItemId: inv.inventoryItemId,
      quantity: inv.quantity
    }))

    const updatedRecipe = await Recipe.findOneAndUpdate(
      { _id: recipeId, accountId },
      { name: name.trim(), ingredients: cleanedIngredients },
      { new: true }
    )

    if (!updatedRecipe) {
      return { success: false, message: "Recipe tidak ditemukan" }
    }

    return { success: true, data: JSON.parse(JSON.stringify(updatedRecipe)) }
  } catch (error: any) {
    return { success: false, message: error.message }
  }
}
