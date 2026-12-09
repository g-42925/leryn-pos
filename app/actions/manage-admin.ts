"use server"

import { connectToDatabase } from "@/lib/mongodb"
import { admin } from "@/model/admin"
import { role } from "@/model/role"
import { branch } from "@/model/branch"
import bcrypt from "bcrypt"
import { guardAdmin, UNAUTHORIZED } from "@/lib/action-guard"

export async function getAdminsAction(accountId: string) {
  try {
    if (!(await guardAdmin(accountId))) return { ...UNAUTHORIZED, data: [] }
    await connectToDatabase()

    const adminList = await admin.aggregate([
      {
        $match: {
          accountId: accountId,
          role: { $ne: "superadmin" }
        }
      },
      {
        $lookup: {
          from: "roles",
          let: { role: '$role' },
          pipeline: [
            { $match: { $expr: { $eq: ["$name", "$$role"] } } }
          ],
          as: "roleData"
        }
      },
      {
        $addFields: {
          permissions: {
            $map: {
              input: { $arrayElemAt: ["$roleData.permissions", 0] },
              as: "id",
              in: { $toObjectId: "$$id" }
            }
          }
        }
      },
      {
        $lookup: {
          from: "permissions",
          localField: "permissions",
          foreignField: "_id",
          as: "permissions"
        }
      },
      {
        $project: {
          roleData: 0,
          password: 0
        }
      },
      {
        $sort: {
          createdAt: -1
        }
      }
    ])

    return {
      success: true,
      data: JSON.parse(JSON.stringify(adminList))
    }
  }
  catch (error: any) {
    return {
      success: false,
      message: error.message
    }
  }
}

export async function addAdminAction(accountId: string, username: string, name: string, passwordRaw: string, roleId: string, branchId: string) {
  try {
    if (!(await guardAdmin(accountId))) return UNAUTHORIZED
    if (!username?.trim() || !name?.trim()) return { success: false, message: "Username dan nama wajib diisi." }
    if (!passwordRaw || passwordRaw.length < 6) return { success: false, message: "Password minimal 6 karakter." }
    await connectToDatabase()

    // Check if username exists globally or per account?
    const existing = await admin.findOne({ username })

    if (existing) return { success: false, message: "Username sudah digunakan!" }

    // Role dan cabang harus milik akun yang sama
    const _role = await role.findOne({ _id: roleId, accountId })
    if (!_role) return { success: false, message: "Role tidak ditemukan." }
    if (branchId) {
      const _branch = await branch.findOne({ _id: branchId, accountId })
      if (!_branch) return { success: false, message: "Cabang tidak ditemukan." }
    }

    const password = await bcrypt.hash(passwordRaw, 10)

    const newAdmin = await admin.create({
      accountId,
      username,
      name,
      password,
      role: _role.name,
      branch: branchId,
    })

    const plainAdmin = newAdmin.toObject()
    delete plainAdmin.password

    return { success: true, data: JSON.parse(JSON.stringify(plainAdmin)) }
  }
  catch (error: any) {
    return { success: false, message: error.message }
  }
}

export async function deleteAdminAction(adminId: string, accountId: string) {
  try {
    if (!(await guardAdmin(accountId))) return UNAUTHORIZED
    await connectToDatabase()

    const result = await admin.deleteOne({ _id: adminId, accountId, role: { $ne: "superadmin" } })
    if (result.deletedCount === 0) {
      return { success: false, message: "Admin tidak ditemukan atau gagal dihapus." }
    }

    return { success: true }
  } catch (error: any) {
    return { success: false, message: error.message }
  }
}

export async function editAdminAction(adminId: string, accountId: string, username: string, name: string, passwordRaw: string, roleId: string, branchId: string) {
  try {
    if (!(await guardAdmin(accountId))) return UNAUTHORIZED
    await connectToDatabase()

    const existingUser = await admin.findOne({ username, _id: { $ne: adminId } })
    if (existingUser) return { success: false, message: "Username sudah digunakan!" }

    const _role = await role.findOne({ _id: roleId, accountId })
    if (!_role) return { success: false, message: "Role tidak ditemukan." }
    if (branchId) {
      const _branch = await branch.findOne({ _id: branchId, accountId })
      if (!_branch) return { success: false, message: "Cabang tidak ditemukan." }
    }

    const updateData: any = {
      username,
      name,
      role: _role.name,
      branch: branchId
    }

    if (passwordRaw) {
      if (passwordRaw.length < 6) return { success: false, message: "Password minimal 6 karakter." }
      updateData.password = await bcrypt.hash(passwordRaw, 10)
    }

    const updatedAdmin = await admin.findOneAndUpdate(
      { _id: adminId, accountId, role: { $ne: "superadmin" } },
      updateData,
      { new: true }
    ).select('-password')

    if (!updatedAdmin) {
      return { success: false, message: "Admin tidak ditemukan" }
    }

    return { success: true, data: JSON.parse(JSON.stringify(updatedAdmin)) }
  } catch (error: any) {
    return { success: false, message: error.message }
  }
}
