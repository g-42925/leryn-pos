"use server"

import { connectToDatabase } from "@/lib/mongodb"
import { role } from "@/model/role"
import { guardAdmin, guardSuperadmin, UNAUTHORIZED } from "@/lib/action-guard"
import { STAFF_CAPABILITIES, type StaffCapability } from "@/lib/staff-permission"

const ACCESS_TYPES = ["kasir", "dapur", "waitress", "bar"]

/** Hanya izinkan id kapabilitas yang dikenal; duplikat dibuang. `undefined` = jangan ubah. */
function normalizeCapabilities(capabilities?: string[]): StaffCapability[] | undefined {
  if (!Array.isArray(capabilities)) return undefined
  const valid = new Set(STAFF_CAPABILITIES.map((c) => c.id))
  return Array.from(new Set(capabilities.filter((c): c is StaffCapability => valid.has(c as StaffCapability))))
}

export async function getRolesAction(accountId: string) {
  try {
    const scope = await guardAdmin(accountId)
    if (!scope) return { ...UNAUTHORIZED, data: [] }
    accountId = scope

    await connectToDatabase()

    // Fetch all roles for this account
    const rolesList = await role.find({ accountId }).sort({ createdAt: -1 })

    return { success: true, data: JSON.parse(JSON.stringify(rolesList)) }
  }
  catch (error: any) {
    return { success: false, message: error.message }
  }
}

export async function addRoleAction(accountId: string, name: string, permissions: string[], capabilities?: string[]) {
  try {
    const scope = await guardSuperadmin(accountId)
    if (!scope) return UNAUTHORIZED
    accountId = scope

    await connectToDatabase()

    const existing = await role.findOne({ accountId, name: { $regex: new RegExp(`^${name}$`, "i") } })
    if (existing) {
      return { success: false, message: "Nama peran (Role) ini sudah ada." }
    }

    // permissions[0] is the accessType (kasir/dapur/waitress/bar)
    const accessType = permissions[0] || "kasir"
    if (!ACCESS_TYPES.includes(accessType)) {
      return { success: false, message: "Tipe akses tidak valid." }
    }
    const sanitizedCaps = normalizeCapabilities(capabilities)
    const newRole = await role.create({
      accountId,
      name,
      permissions: [], // kept for legacy compatibility
      accessType,
      capabilities: sanitizedCaps,
    })

    return { success: true, data: JSON.parse(JSON.stringify(newRole)) }
  }
  catch (error: any) {
    return { success: false, message: error.message }
  }
}

export async function deleteRoleAction(roleId: string, accountId: string) {
  try {
    await connectToDatabase()
    const result = await role.findOneAndDelete({ _id: roleId, accountId })
    if (!result) return { success: false, message: "Role tidak ditemukan" }
    return { success: true }
  }
  catch (error: any) {
    return { success: false, message: error.message }
  }
}

export async function editRoleAction(roleId: string, accountId: string, name: string, permissions: string[], capabilities?: string[]) {
  try {
    const scope = await guardSuperadmin(accountId)
    if (!scope) return UNAUTHORIZED
    accountId = scope
    await connectToDatabase()
    
    const existing = await role.findOne({ _id: { $ne: roleId }, accountId, name: { $regex: new RegExp(`^${name}$`, "i") } })
    if (existing) {
      return { success: false, message: "Nama peran (Role) ini sudah ada." }
    }

    // permissions[0] is the accessType (kasir/dapur/waitress/bar)
    const accessType = permissions[0] || "kasir"
    if (!ACCESS_TYPES.includes(accessType)) {
      return { success: false, message: "Tipe akses tidak valid." }
    }
    const updatedRole = await role.findOneAndUpdate(
      { _id: roleId, accountId },
      { name, accessType, capabilities: normalizeCapabilities(capabilities) },
      { new: true }
    )

    if (!updatedRole) {
       return { success: false, message: "Role tidak ditemukan" }
    }

    return { success: true, data: JSON.parse(JSON.stringify(updatedRole)) }
  } catch (error: any) {
    return { success: false, message: error.message }
  }
}

