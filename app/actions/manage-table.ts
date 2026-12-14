"use server"

import crypto from "crypto"
import { connectToDatabase } from "@/lib/mongodb"
import TableArea from "@/model/table-area"
import Table from "@/model/table"
import { guardAdmin, guardBranch, guardRead, UNAUTHORIZED } from "@/lib/action-guard"

export async function getTableAreasAction(accountId: string, branchId: string) {
  try {
    const scope = await guardBranch(accountId, branchId)
    if (!scope) return { ...UNAUTHORIZED, data: [] }
    accountId = scope.accountId
    branchId = scope.branchId

    await connectToDatabase()
    const areas = await TableArea.find({ accountId, branchId }).sort({ createdAt: -1 }).lean()
    return { success: true, data: JSON.parse(JSON.stringify(areas)) }
  } catch (error: unknown) {
    return { success: false, message: (error as Error).message }
  }
}

export async function addTableAreaAction(accountId: string, branchId: string, name: string) {
  try {
    const scope = await guardBranch(accountId, branchId)
    if (!scope || !(await guardAdmin(accountId))) return UNAUTHORIZED
    accountId = scope.accountId
    branchId = scope.branchId

    await connectToDatabase()
    const newArea = await TableArea.create({
      accountId,
      branchId,
      name
    })
    return { success: true, data: JSON.parse(JSON.stringify(newArea)) }
  } catch (error: unknown) {
    if ((error as any).code === 11000) {
      return { success: false, message: "Area table dengan nama tersebut sudah ada" }
    }
    return { success: false, message: (error as Error).message }
  }
}

export async function getTablesAction(accountId: string, tableAreaId: string) {
  try {
    const scope = await guardRead(accountId)
    if (!scope) return { ...UNAUTHORIZED, data: [] }
    accountId = scope

    await connectToDatabase()
    const tables = await Table.find({ accountId, tableAreaId }).sort({ createdAt: -1 }).lean()
    return { success: true, data: JSON.parse(JSON.stringify(tables)) }
  } catch (error: any) {
    return { success: false, message: error.message }
  }
}

export async function getBranchTablesAction(accountId: string, branchId: string) {
  try {
    const scope = await guardBranch(accountId, branchId)
    if (!scope) return { ...UNAUTHORIZED, data: [] }
    accountId = scope.accountId
    branchId = scope.branchId

    await connectToDatabase()
    const tables = await Table.find({ accountId, branchId }).sort({ createdAt: -1 }).lean()
    return { success: true, data: JSON.parse(JSON.stringify(tables)) }
  } catch (error: any) {
    return { success: false, message: error.message }
  }
}

export async function addTableAction(accountId: string, branchId: string, tableAreaId: string, name: string, capacity: number) {
  try {
    const scope = await guardBranch(accountId, branchId)
    if (!scope || !(await guardAdmin(accountId))) return UNAUTHORIZED
    accountId = scope.accountId
    branchId = scope.branchId

    await connectToDatabase()

    if (capacity <= 0) {
      return { success: false, message: "Kapasitas meja harus lebih dari 0" }
    }

    const area = await TableArea.findOne({ _id: tableAreaId, accountId, branchId })
    if (!area) return { success: false, message: "Area meja tidak ditemukan di cabang ini" }

    const newTable = await Table.create({
      accountId,
      branchId,
      tableAreaId,
      name,
      capacity,
      qrToken: crypto.randomBytes(16).toString("hex"),
    })

    return { success: true, data: JSON.parse(JSON.stringify(newTable)) }
  } catch (error: unknown) {
    if ((error as any).code === 11000) {
      return { success: false, message: "Meja dengan nama tersebut sudah ada" }
    }
    return { success: false, message: (error as Error).message }
  }
}

export async function updateTablePositionAction(accountId: string, tableId: string, x: number, y: number) {
  try {
    const scope = await guardAdmin(accountId)
    if (!scope) return UNAUTHORIZED

    await connectToDatabase()
    const updatedTable = await Table.findOneAndUpdate(
      { _id: tableId, accountId: scope },
      { $set: { x, y } },
      { new: true }
    )
    if (!updatedTable) {
      return { success: false, message: "Meja tidak ditemukan" }
    }
    return { success: true, data: JSON.parse(JSON.stringify(updatedTable)) }
  } catch (error: unknown) {
    return { success: false, message: (error as Error).message }
  }
}

/**
 * Pastikan meja punya QR token publik (untuk self-order pelanggan).
 * Token lama tidak dirotasi kecuali diminta lewat resetQrTokenAction.
 */
export async function ensureQrTokenAction(tableId: string) {
  try {
    await connectToDatabase()
    const table = await Table.findById(tableId)
    if (!table) return { success: false, message: "Meja tidak ditemukan" }

    const scope = await guardAdmin(table.accountId)
    if (!scope) return UNAUTHORIZED

    if (!table.qrToken) {
      table.qrToken = crypto.randomBytes(16).toString("hex")
      await table.save()
    }

    return {
      success: true,
      data: { tableId: String(table._id), name: table.name, qrToken: table.qrToken },
    }
  } catch (error: unknown) {
    return { success: false, message: (error as Error).message }
  }
}

export async function resetQrTokenAction(tableId: string) {
  try {
    await connectToDatabase()
    const table = await Table.findById(tableId)
    if (!table) return { success: false, message: "Meja tidak ditemukan" }

    const scope = await guardAdmin(table.accountId)
    if (!scope) return UNAUTHORIZED

    table.qrToken = crypto.randomBytes(16).toString("hex")
    await table.save()

    return {
      success: true,
      data: { tableId: String(table._id), name: table.name, qrToken: table.qrToken },
    }
  } catch (error: unknown) {
    return { success: false, message: (error as Error).message }
  }
}
