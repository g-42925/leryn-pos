"use server"

import { connectToDatabase } from "@/lib/mongodb"
import { normalizeAllowedOrderTypes } from "@/lib/menu-order-types"
import Menu from "@/model/menu"
import Recipe from "@/model/recipe"
import MenuCategory from "@/model/menu-category"
import "@/model/branch"
import { inventoryItem } from "@/model/inventory-item"
import PurchaseItem from "@/model/purchase-item"
import PreparedIngredient from "@/model/prepared-ingredient"
import { computePreparedCostPerUsageUnit } from "@/lib/prepared-ingredient"
import { computeRecipeCost, isPriceBelowCost } from "@/lib/recipe-cost"
import mongoose from "mongoose"
import { guardAdmin, guardBranch, guardRead, UNAUTHORIZED } from "@/lib/action-guard"

async function loadCostItemMap(accountId: string, ingredientIds: unknown[]) {
  const [items, purchaseItems, preparedItems] = await Promise.all([
    inventoryItem.find({ _id: { $in: ingredientIds }, accountId }).lean(),
    PurchaseItem.find({ _id: { $in: ingredientIds }, accountId }).lean(),
    PreparedIngredient.find({ _id: { $in: ingredientIds }, accountId }).lean(),
  ])
  const itemById = new Map<string, any>((items as any[]).map((i) => [String(i._id), i]))
  for (const pi of purchaseItems as any[]) {
    itemById.set(String(pi._id), {
      ...pi,
      usageUnit: pi.usageUnit || pi.stockUnit,
      costPerUsageUnit: Number(pi.averageCostPerUsageUnit) || 0,
    })
  }
  for (const prep of preparedItems as any[]) {
    itemById.set(String(prep._id), {
      ...prep,
      costPerUsageUnit: computePreparedCostPerUsageUnit(prep.price),
    })
  }
  return itemById
}

export async function getMenusAction(accountId: string) {
  try {
    const scope = await guardRead(accountId)
    if (!scope) return { ...UNAUTHORIZED, data: [] }
    accountId = scope

    await connectToDatabase()
    const menus = await Menu.find({ accountId })
      .populate('branchId', 'name')
      .populate('recipeId', 'name')
      .populate('categoryId', 'name')
      .sort({ createdAt: -1 })
      .lean()

    const recipeIds = menus
      .map((m: any) => m.recipeId?._id ?? m.recipeId)
      .filter(Boolean)
    const recipes = recipeIds.length
      ? await Recipe.find({ _id: { $in: recipeIds }, accountId }).select('ingredients').lean()
      : []
    const ingredientIds = (recipes as any[]).flatMap((r) => (r.ingredients || []).map((i: any) => i.inventoryItemId))
    const itemById = ingredientIds.length
      ? await loadCostItemMap(accountId, ingredientIds)
      : new Map<string, any>()
    const costByRecipe = new Map(
      (recipes as any[]).map((r) => [String(r._id), computeRecipeCost(r.ingredients || [], itemById)])
    )

    // Sertakan HPP per porsi agar daftar menu bisa menandai harga jual di bawah modal.
    const data = menus.map((menu: any) => {
      const cost = costByRecipe.get(String(menu.recipeId?._id ?? menu.recipeId))
      return {
        ...menu,
        hpp: cost && cost.breakdown.length > 0 ? cost.totalCost : null,
        hppMissingCost: cost?.missingCost || [],
        belowCost: cost ? isPriceBelowCost(menu.price, cost.totalCost) : false,
      }
    })
    return { success: true, data: JSON.parse(JSON.stringify(data)) }
  } catch (error: any) {
    return { success: false, message: error.message, data: [] }
  }
}

export async function getBranchRecipesAction(branchId: string, accountId: string) {
  try {
    const scope = await guardBranch(accountId, branchId)
    if (!scope) return { ...UNAUTHORIZED, data: [] }
    accountId = scope.accountId
    branchId = scope.branchId

    await connectToDatabase()
    const recipes = await Recipe.find({ accountId }).sort({ name: 1 }).lean()
    return { success: true, data: JSON.parse(JSON.stringify(recipes)) }
  } catch (error: any) {
    return { success: false, message: error.message, data: [] }
  }
}

// HPP per porsi untuk satu resep: jumlah bahan x costPerUsageUnit tiap bahan.
// Dipakai form tambah menu agar pemilik usaha tahu modal per porsi sebelum
// menetapkan harga jual.
export async function getRecipeCostAction(recipeId: string, accountId: string) {
  try {
    const scope = await guardRead(accountId)
    if (!scope) return { ...UNAUTHORIZED, data: null }
    accountId = scope

    await connectToDatabase()
    if (!mongoose.Types.ObjectId.isValid(recipeId)) {
      return { success: false, message: "Resep tidak valid", data: null }
    }

    const recipe = await Recipe.findOne({
      _id: recipeId,
      accountId,
    }).lean()
    if (!recipe) return { success: false, message: "Resep tidak ditemukan", data: null }

    const ingredientIds = (recipe.ingredients || []).map((i: any) => i.inventoryItemId)
    const itemById = ingredientIds.length
      ? await loadCostItemMap(accountId, ingredientIds)
      : new Map<string, any>()

    return {
      success: true,
      data: {
        recipeName: recipe.name,
        ...computeRecipeCost(recipe.ingredients || [], itemById),
      },
    }
  } catch (error: any) {
    return { success: false, message: error.message, data: null }
  }
}

export async function getBranchCategoriesAction(branchId: string, accountId: string) {
  try {
    const scope = await guardBranch(accountId, branchId)
    if (!scope) return { ...UNAUTHORIZED, data: [] }
    accountId = scope.accountId
    branchId = scope.branchId

    await connectToDatabase()
    if (!mongoose.Types.ObjectId.isValid(branchId)) {
      return { success: true, data: [] }
    }
    const categories = await MenuCategory.find({
      branchId: new mongoose.Types.ObjectId(branchId),
      accountId
    }).sort({ name: 1 }).lean()
    return { success: true, data: JSON.parse(JSON.stringify(categories)) }
  } catch (error: any) {
    return { success: false, message: error.message, data: [] }
  }
}

export async function addMenuCategoryAction(accountId: string, branchId: string, name: string) {
  try {
    const scope = await guardBranch(accountId, branchId)
    if (!scope || !(await guardAdmin(accountId))) return UNAUTHORIZED
    accountId = scope.accountId
    branchId = scope.branchId

    await connectToDatabase()

    const newCategory = await MenuCategory.create({
      accountId,
      branchId,
      name
    })

    return { success: true, data: JSON.parse(JSON.stringify(newCategory)) }
  }
  catch (error: any) {
    if (error.code === 11000) {
      return { success: false, message: "Kategori dengan nama tersebut sudah ada di cabang ini" }
    }
    return { success: false, message: error.message }
  }
}

export async function addMenuAction(accountId: string, branchId: string, categoryId: string, recipeId: string, name: string, price: number, taxIncluded: boolean = false, taxIds: string[] | null = null, allowedOrderTypes: string[] | null = null, station: string = "kitchen") {
  try {
    const scope = await guardBranch(accountId, branchId)
    if (!scope || !(await guardAdmin(accountId))) return UNAUTHORIZED
    accountId = scope.accountId
    branchId = scope.branchId

    await connectToDatabase()

    if (price < 0) {
      return { success: false, message: "Harga tidak boleh negatif" }
    }

    if (station !== "kitchen" && station !== "bar") {
      return { success: false, message: "Station pemrosesan harus Kitchen atau Bar" }
    }

    let normalizedOrderTypes: ReturnType<typeof normalizeAllowedOrderTypes> = null
    if (allowedOrderTypes !== null) {
      normalizedOrderTypes = normalizeAllowedOrderTypes(allowedOrderTypes)
      if (!normalizedOrderTypes) {
        return { success: false, message: "Pilih minimal satu tipe penyajian (Dine In / Take Away)" }
      }
    }

    const newMenu = await Menu.create({
      accountId,
      branchId,
      categoryId,
      recipeId,
      name,
      price,
      taxIncluded,
      station,
      // null = pakai semua pajak akun (perilaku lama); array = hanya pajak terpilih
      ...(taxIds === null ? {} : { taxIds: taxIds.filter(id => mongoose.Types.ObjectId.isValid(id)) }),
      ...(normalizedOrderTypes ? { allowedOrderTypes: normalizedOrderTypes } : {})
    })

    return { success: true, data: JSON.parse(JSON.stringify(newMenu)) }
  } catch (error: any) {
    if (error.code === 11000) {
      return { success: false, message: "Menu dengan nama tersebut sudah ada di cabang ini" }
    }
    return { success: false, message: error.message }
  }
}

export async function editMenuAction(menuId: string, accountId: string, name: string, price: number, taxIncluded: boolean, categoryId: string, taxIds: string[] | null = null, allowedOrderTypes: string[] | null = null, station: string = "kitchen") {
  try {
    const scope = await guardAdmin(accountId)
    if (!scope) return UNAUTHORIZED
    accountId = scope

    await connectToDatabase()

    if (price < 0) {
      return { success: false, message: "Harga tidak boleh negatif" }
    }

    if (station !== "kitchen" && station !== "bar") {
      return { success: false, message: "Station pemrosesan harus Kitchen atau Bar" }
    }

    let normalizedOrderTypes: ReturnType<typeof normalizeAllowedOrderTypes> = null
    if (allowedOrderTypes !== null) {
      normalizedOrderTypes = normalizeAllowedOrderTypes(allowedOrderTypes)
      if (!normalizedOrderTypes) {
        return { success: false, message: "Pilih minimal satu tipe penyajian (Dine In / Take Away)" }
      }
    }

    const updatedMenu = await Menu.findOneAndUpdate(
      { _id: menuId, accountId },
      {
        name,
        price,
        taxIncluded,
        categoryId,
        station,
        // null = pakai semua pajak akun (perilaku lama); array = hanya pajak terpilih
        ...(taxIds === null
          ? {}
          : { taxIds: taxIds.filter(id => mongoose.Types.ObjectId.isValid(id)) }),
        ...(normalizedOrderTypes ? { allowedOrderTypes: normalizedOrderTypes } : {})
      },
      { new: true }
    )

    if (!updatedMenu) {
      return { success: false, message: "Menu tidak ditemukan" }
    }

    return { success: true, data: JSON.parse(JSON.stringify(updatedMenu)) }
  } catch (error: any) {
    if (error.code === 11000) {
      return { success: false, message: "Menu dengan nama tersebut sudah ada di cabang ini" }
    }
    return { success: false, message: error.message }
  }
}

export async function toggleMenuAvailabilityAction(menuId: string, accountId: string, isAvailable: boolean) {
  try {
    const scope = await guardAdmin(accountId)
    if (!scope) return UNAUTHORIZED

    await connectToDatabase()

    const menu = await Menu.findOneAndUpdate(
      { _id: menuId, accountId: scope },
      { isAvailable },
      { new: true }
    )
    if (!menu) return { success: false, message: "Menu tidak ditemukan" }

    return { success: true, data: JSON.parse(JSON.stringify(menu)) }
  } catch (error: any) {
    return { success: false, message: error.message }
  }
}
