"use server"

import { connectToDatabase } from "@/lib/mongodb"
import Menu from "@/model/menu"
import Recipe from "@/model/recipe"
import MenuCategory from "@/model/menu-category"
import { inventoryItem } from "@/model/inventory-item"
import PurchaseItem from "@/model/purchase-item"
import PreparedIngredient from "@/model/prepared-ingredient"
import { computePreparedCostPerUsageUnit } from "@/lib/prepared-ingredient"
import mongoose from "mongoose"
import { guardAdmin, guardBranch, guardRead, UNAUTHORIZED } from "@/lib/action-guard"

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
    return { success: true, data: JSON.parse(JSON.stringify(menus)) }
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
    const [items, purchaseItems, preparedItems] = await Promise.all([
      inventoryItem.find({ _id: { $in: ingredientIds }, accountId }).lean(),
      PurchaseItem.find({ _id: { $in: ingredientIds }, accountId }).lean(),
      PreparedIngredient.find({ _id: { $in: ingredientIds }, accountId }).lean(),
    ])
    const itemById = new Map((items as any[]).map((i) => [String(i._id), i]))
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

    let totalCost = 0
    const missingCost: string[] = []
    const breakdown = (recipe.ingredients || []).map((ing: any) => {
      const item: any = itemById.get(String(ing.inventoryItemId))
      const unitCost = Number(item?.costPerUsageUnit) || 0
      const quantity = Number(ing.quantity) || 0
      const lineCost = quantity * unitCost
      totalCost += lineCost
      if (item && !unitCost) missingCost.push(item.name)
      return {
        name: item?.name || "Bahan tidak ditemukan",
        quantity,
        usageUnit: item?.usageUnit || "",
        unitCost,
        lineCost,
      }
    })

    return {
      success: true,
      data: {
        recipeName: recipe.name,
        totalCost: Math.round(totalCost * 100) / 100,
        breakdown,
        missingCost,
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

export async function addMenuAction(accountId: string, branchId: string, categoryId: string, recipeId: string, name: string, price: number, taxIncluded: boolean = false, taxIds: string[] | null = null) {
  try {
    const scope = await guardBranch(accountId, branchId)
    if (!scope || !(await guardAdmin(accountId))) return UNAUTHORIZED
    accountId = scope.accountId
    branchId = scope.branchId

    await connectToDatabase()

    if (price < 0) {
      return { success: false, message: "Harga tidak boleh negatif" }
    }

    const newMenu = await Menu.create({
      accountId,
      branchId,
      categoryId,
      recipeId,
      name,
      price,
      taxIncluded,
      // null = pakai semua pajak akun (perilaku lama); array = hanya pajak terpilih
      ...(taxIds === null ? {} : { taxIds: taxIds.filter(id => mongoose.Types.ObjectId.isValid(id)) })
    })

    return { success: true, data: JSON.parse(JSON.stringify(newMenu)) }
  } catch (error: any) {
    if (error.code === 11000) {
      return { success: false, message: "Menu dengan nama tersebut sudah ada di cabang ini" }
    }
    return { success: false, message: error.message }
  }
}

export async function editMenuAction(menuId: string, accountId: string, name: string, price: number, taxIncluded: boolean, categoryId: string, taxIds: string[] | null = null) {
  try {
    const scope = await guardAdmin(accountId)
    if (!scope) return UNAUTHORIZED
    accountId = scope

    await connectToDatabase()

    if (price < 0) {
      return { success: false, message: "Harga tidak boleh negatif" }
    }

    const updatedMenu = await Menu.findOneAndUpdate(
      { _id: menuId, accountId },
      {
        name,
        price,
        taxIncluded,
        categoryId,
        // null = pakai semua pajak akun (perilaku lama); array = hanya pajak terpilih
        ...(taxIds === null
          ? {}
          : { taxIds: taxIds.filter(id => mongoose.Types.ObjectId.isValid(id)) })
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
