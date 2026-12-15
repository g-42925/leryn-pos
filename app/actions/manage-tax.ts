"use server"

import { connectToDatabase } from "@/lib/mongodb"
import Tax from "@/model/tax"
import { guardRead, guardSuperadmin, UNAUTHORIZED } from "@/lib/action-guard"

export async function getTaxesAction(accountId: string) {
  try {
    const scope = await guardRead(accountId)
    if (!scope) return { ...UNAUTHORIZED, data: [] }
    accountId = scope

    await connectToDatabase()
    const taxes = await Tax.find({ accountId }).sort({ createdAt: -1 }).lean()
    return { success: true, data: JSON.parse(JSON.stringify(taxes)) }
  } catch (error: any) {
    return { success: false, message: error.message }
  }
}

export async function updateTaxAction(accountId: string, taxId: string, name: string, percentage: number) {
  try {
    const scope = await guardSuperadmin(accountId)
    if (!scope) return UNAUTHORIZED
    accountId = scope

    await connectToDatabase()

    if (percentage < 0) {
      return { success: false, message: "Persentase tidak boleh negatif" }
    }
    if (!name.trim()) {
      return { success: false, message: "Nama pajak tidak boleh kosong" }
    }

    const updatedTax = await Tax.findOneAndUpdate(
      { _id: taxId, accountId },
      { name: name.trim(), percentage },
      { new: true }
    )

    if (!updatedTax) {
      return { success: false, message: "Tax tidak ditemukan" }
    }

    return { success: true, data: JSON.parse(JSON.stringify(updatedTax)) }
  } catch (error: any) {
    if (error.code === 11000) {
      return { success: false, message: "Tax dengan nama tersebut sudah ada" }
    }
    return { success: false, message: error.message }
  }
}

export async function addTaxAction(accountId: string, name: string, percentage: number) {
  try {
    const scope = await guardSuperadmin(accountId)
    if (!scope) return UNAUTHORIZED
    accountId = scope

    await connectToDatabase()
    
    if (percentage < 0) {
      return { success: false, message: "Persentase tidak boleh negatif" }
    }

    const newTax = await Tax.create({
      accountId,
      name,
      percentage
    })

    return { success: true, data: JSON.parse(JSON.stringify(newTax)) }
  } catch (error: any) {
    if (error.code === 11000) {
      return { success: false, message: "Tax dengan nama tersebut sudah ada" }
    }
    return { success: false, message: error.message }
  }
}
