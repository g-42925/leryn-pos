import { connectToDatabase } from "@/lib/mongodb"
import { getAdminSession, getStaffSession } from "@/lib/auth"
import { role as RoleModel } from "@/model/role"

/**
 * Kapabilitas staff menggantikan "permission" lama yang tidak pernah
 * ditegakkan (role.permissions selalu kosong). Admin selalu diizinkan;
 * staff dicek berdasarkan role.capabilities, dengan default per tipe akses
 * selama role belum diatur eksplisit.
 */

export type { StaffCapability } from "@/lib/staff-capabilities"
export { STAFF_CAPABILITIES } from "@/lib/staff-capabilities"
import {
  STAFF_CAPABILITIES,
  DEFAULT_CAPABILITIES,
  type StaffCapability,
} from "@/lib/staff-capabilities"

export interface StaffActor {
  accountId: string
  branchId: string
  staffId: string
  role: string
  capabilities: StaffCapability[]
}

function normalizeRoleCapabilities(raw: unknown): StaffCapability[] | null {
  if (!Array.isArray(raw)) return null
  const valid = new Set(STAFF_CAPABILITIES.map((c) => c.id))
  return raw.filter((c): c is StaffCapability => valid.has(c as StaffCapability))
}

export async function getStaffActor(): Promise<StaffActor | null> {
  const session = await getStaffSession()
  if (!session || !session.branchId) return null

  await connectToDatabase()

  const roleDoc: any = await RoleModel.findOne({
    accountId: session.accountId,
    name: session.role,
  }).lean()

  const accessType = roleDoc?.accessType || "kasir"
  const stored = normalizeRoleCapabilities(roleDoc?.capabilities)
  const capabilities = stored ?? DEFAULT_CAPABILITIES[accessType] ?? []

  return {
    accountId: session.accountId,
    branchId: session.branchId,
    staffId: session.staffId || session.sub,
    role: session.role || "",
    capabilities,
  }
}

/** Admin boleh melakukan semua aksi; staff harus punya kapabilitasnya. */
export async function assertCapability(
  capability: StaffCapability
): Promise<{ ok: true; actor: StaffActor } | { ok: false; message: string }> {
  const adminSession = await getAdminSession()
  if (adminSession) {
    const staff = await getStaffActor()
    return {
      ok: true,
      actor: staff || {
        accountId: adminSession.accountId || "",
        branchId: adminSession.branchId || "",
        staffId: adminSession.sub,
        role: "admin",
        capabilities: STAFF_CAPABILITIES.map((c) => c.id),
      },
    }
  }

  const actor = await getStaffActor()
  if (!actor) return { ok: false, message: "Sesi tidak valid." }

  if (!actor.capabilities.includes(capability)) {
    const label = STAFF_CAPABILITIES.find((c) => c.id === capability)?.label || capability
    return {
      ok: false,
      message: `Akses ditolak: role "${actor.role}" tidak memiliki izin "${label}". Minta admin mengatur izin role.`,
    }
  }

  return { ok: true, actor }
}
