"use server"

import { connectToDatabase } from "@/lib/mongodb"
import AdditionalMenu from "@/model/additional-menu"
import Menu from "@/model/menu"
import { guardAdmin, guardBranch, guardRead, UNAUTHORIZED } from "@/lib/action-guard"

export async function getAdditionalMenusAction(accountId: string) {
  try {
    const scope = await guardRead(accountId)
    if (!scope) return { ...UNAUTHORIZED, data: [] }
    accountId = scope

    await connectToDatabase()
    const additionalMenus = await AdditionalMenu.find({ accountId })
      .populate('branchId', 'name')
      .populate('menuId', 'name')
      .sort({ createdAt: -1 })
      .lean()
      
    // Additional sanity checks, if Branch or Menu got deleted but orphan additional menus exist
    const validData = additionalMenus.filter((item: any) => item.branchId && item.menuId)
    
    return { success: true, data: JSON.parse(JSON.stringify(validData)) }
  } catch (error: any) {
    return { success: false, message: error.message }
  }
}

export async function getBranchMenusAction(branchId: string, accountId: string) {
  try {
    const scope = await guardBranch(accountId, branchId)
    if (!scope) return { ...UNAUTHORIZED, data: [] }
    accountId = scope.accountId
    branchId = scope.branchId

    await connectToDatabase()
    const menus = await Menu.find({ branchId, accountId }).sort({ name: 1 }).lean()
    
    return { success: true, data: JSON.parse(JSON.stringify(menus)) }
  } catch (error: any) {
    return { success: false, message: error.message }
  }
}

export async function addAdditionalMenuAction(accountId: string, branchId: string, menuId: string, name: string, price: number) {
  try {
    await connectToDatabase()
    
    if (price < 0) {
      return { success: false, message: "Harga tidak boleh negatif" }
    }

    const scope = await guardBranch(accountId, branchId)
    if (!scope || !(await guardAdmin(accountId))) return UNAUTHORIZED
    accountId = scope.accountId
    branchId = scope.branchId

    const menuDoc = await Menu.findOne({ _id: menuId, accountId, branchId })
    if (!menuDoc) return { success: false, message: "Menu tidak ditemukan di cabang ini" }

    const newAdditionalMenu = await AdditionalMenu.create({
      accountId,
      branchId,
      menuId,
      name,
      price
    })

    const populatedMenu = await AdditionalMenu.findById(newAdditionalMenu._id)
      .populate('branchId', 'name')
      .populate('menuId', 'name')
      .lean()

    return { success: true, data: JSON.parse(JSON.stringify(populatedMenu)) }
  } catch (error: any) {
    if (error.code === 11000) {
      return { success: false, message: "Menu tambahan dengan nama tersebut sudah ada di menu utama ini" }
    }
    return { success: false, message: error.message }
  }
}

export async function editAdditionalMenuAction(additionalMenuId: string, accountId: string, name: string, price: number) {
  try {
    const scope = await guardAdmin(accountId)
    if (!scope) return UNAUTHORIZED
    accountId = scope

    await connectToDatabase()

    if (price < 0) {
      return { success: false, message: "Harga tidak boleh negatif" }
    }

    const updatedAdditionalMenu = await AdditionalMenu.findOneAndUpdate(
      { _id: additionalMenuId, accountId },
      { name, price },
      { new: true }
    )
    .populate('branchId', 'name')
    .populate('menuId', 'name')
    .lean()

    if (!updatedAdditionalMenu) {
      return { success: false, message: "Modifier tidak ditemukan" }
    }

    return { success: true, data: JSON.parse(JSON.stringify(updatedAdditionalMenu)) }
  } catch (error: any) {
    if (error.code === 11000) {
      return { success: false, message: "Menu tambahan dengan nama tersebut sudah ada di menu utama ini" }
    }
    return { success: false, message: error.message }
  }
}
