"use server"

import { connectToDatabase } from "@/lib/mongodb"
import { branch } from "@/model/branch"
import { guardAdmin, guardRead, guardSuperadmin, UNAUTHORIZED } from "@/lib/action-guard"

export async function getBranchesAction(accountId: string) {
  try {
    const scope = await guardRead(accountId)
    if (!scope) return { ...UNAUTHORIZED, data: [] }
    accountId = scope

    await connectToDatabase()

    const branches = await branch.find({ accountId }).sort({ createdAt: -1 }).lean()

    return { success: true, data: JSON.parse(JSON.stringify(branches)) }
  }
  catch (error: any) {
    return { success: false, message: error.message }
  }
}

export async function updateBranchAction(accountId: string, branchId: string, name: string, address: string) {
  try {
    const scope = await guardSuperadmin(accountId)
    if (!scope) return UNAUTHORIZED
    accountId = scope
    await guardAdmin(accountId)

    const trimmedName = (name || "").trim()
    if (!trimmedName) return { success: false, message: "Nama cabang wajib diisi." }

    await connectToDatabase()

    const existing = await branch.findOne({ _id: branchId, accountId })
    if (!existing) return { success: false, message: "Cabang tidak ditemukan." }

    existing.name = trimmedName
    existing.address = (address || "").trim()
    await existing.save()
    return { success: true, data: JSON.parse(JSON.stringify(existing)) }
  }
  catch (error: any) {
    if (error?.code === 11000) {
      return { success: false, message: "Nama cabang sudah dipakai." }
    }
    return { success: false, message: error.message }
  }
}

export async function addBranchAction(accountId: string, name: string, address: string) {
  try {
    const scope = await guardSuperadmin(accountId)
    if (!scope) return UNAUTHORIZED
    accountId = scope
    await guardAdmin(accountId)

    await connectToDatabase()

    const newBranch = await branch.create({ accountId, name, address })
    return { success: true, data: JSON.parse(JSON.stringify(newBranch)) }
  }
  catch (error: any) {
    return { success: false, message: error.message }
  }
}
