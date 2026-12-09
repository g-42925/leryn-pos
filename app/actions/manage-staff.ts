"use server"

import bcrypt from "bcrypt"
import { connectToDatabase } from "@/lib/mongodb"
import Staff from "@/model/staff"
import Branch from "@/model/branch"
import { guardAdmin, guardBranch, guardRead, UNAUTHORIZED } from "@/lib/action-guard"

export async function getStaffAction(accountId: string) {
  try {
    const scope = await guardRead(accountId)
    if (!scope) return { ...UNAUTHORIZED, data: [] }
    accountId = scope

    await connectToDatabase()

    // Aggregation to fetch staff with their assigned branch details
    const staffList = await Staff.aggregate([
      { $match: { accountId } },
      {
        $lookup: {
          from: "branches",
          let: { brnId: { $toObjectId: "$branchId" } },
          pipeline: [
            { $match: { $expr: { $eq: ["$_id", "$$brnId"] } } }
          ],
          as: "branchData"
        }
      },
      {
        $addFields: {
          branchName: { $arrayElemAt: ["$branchData.name", 0] }
        }
      },
      {
        $project: {
          branchData: 0,
          pin: 0
        }
      },
      { $sort: { createdAt: -1 } }
    ])

    return { success: true, data: JSON.parse(JSON.stringify(staffList)) }
  } catch (error: any) {
    return { success: false, message: error.message }
  }
}

export async function addStaffAction(accountId: string, branchId: string, name: string, pin: string, role: string = "cashier") {
  try {
    const scope = await guardBranch(accountId, branchId)
    if (!scope || !(await guardAdmin(accountId))) return UNAUTHORIZED
    accountId = scope.accountId
    branchId = scope.branchId

    if (!pin || pin.length < 4) {
      return { success: false, message: "PIN minimal 4 karakter." }
    }

    await connectToDatabase()

    const branchDoc = await Branch.findOne({ _id: branchId, accountId })
    if (!branchDoc) return { success: false, message: "Cabang tidak ditemukan." }

    const newStaff = await Staff.create({
      accountId,
      branchId,
      name,
      pin: await bcrypt.hash(pin, 10),
      role
    })
    return { success: true, data: { _id: newStaff._id.toString(), name: newStaff.name, branchId: newStaff.branchId, role: newStaff.role } }
  } catch (error: any) {
    return { success: false, message: error.message }
  }
}

export async function editStaffAction(staffId: string, accountId: string, name: string, branchId: string, role: string) {
  try {
    const scope = await guardBranch(accountId, branchId)
    if (!scope || !(await guardAdmin(accountId))) return UNAUTHORIZED
    accountId = scope.accountId
    branchId = scope.branchId

    await connectToDatabase()

    const updatedStaff = await Staff.findOneAndUpdate(
      { _id: staffId, accountId },
      { name, branchId, role },
      { new: true }
    )

    if (!updatedStaff) {
      return { success: false, message: "Staff tidak ditemukan" }
    }

    return { success: true, data: { _id: updatedStaff._id.toString(), name: updatedStaff.name, branchId: updatedStaff.branchId, role: updatedStaff.role } }
  } catch (error: any) {
    return { success: false, message: error.message }
  }
}
