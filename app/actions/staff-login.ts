"use server"

import bcrypt from "bcrypt"
import { cookies } from "next/headers"
import { timingSafeEqual } from "crypto"
import { connectToDatabase } from "@/lib/mongodb"
import Staff from "@/model/staff"
import Branch from "@/model/branch"
import { role as RoleModel } from "@/model/role"
import { getAccountSession, getStaffSession, resolveAccountScope } from "@/lib/auth"
import { signSession, SESSION_COOKIE } from "@/lib/session"
import { checkRateLimit, clearAttempts, recordFailedAttempt } from "@/lib/rate-limit"

export interface StaffLoginResponse {
  _id: string
  name: string
  branchId: string
  branchName: string
  accountId: string
  role: string
  module: string
}

export interface FormState<T> {
  success: boolean
  message: string
  result?: T
}

const STAFF_SESSION_TTL = 60 * 60 * 12

const ALLOWED_MODULES = ["cashier", "waitress", "kitchen", "bar"] as const

async function resolveModule(roleName: string, accountId: string): Promise<string> {
  const roleDoc = await RoleModel.findOne({ name: roleName, accountId }).lean()
  const nameKey = (roleName || "").trim().toLowerCase()
  const fallbackByRole: Record<string, string> = {
    bar: "bar",
    waitress: "waitress",
    kitchen: "dapur",
    dapur: "dapur",
    cashier: "kasir",
    kasir: "kasir",
  }
  const accessType = (roleDoc as { accessType?: string } | null)?.accessType || fallbackByRole[nameKey] || "kasir"
  if (accessType === "dapur") return "kitchen"
  if (accessType === "waitress") return "waitress"
  if (accessType === "bar") return "bar"
  return "cashier"
}

export async function getBranchesForAccountAction(accountId: string) {
  try {
    const scope = await resolveAccountScope(accountId)
    if (!scope) return { success: false, message: "Sesi tidak valid. Silakan login ulang.", data: [] }

    await connectToDatabase()

    const branches = await Branch.find({ accountId: scope }, { name: 1 }).sort({ name: 1 }).lean()

    return {
      success: true,
      data: JSON.parse(JSON.stringify(branches)),
    }
  }
  catch (error: unknown) {
    return { success: false, message: (error as Error).message, data: [] }
  }
}

export async function getStaffListAction(accountId: string, branchId?: string) {
  try {
    const scope = await resolveAccountScope(accountId)
    if (!scope) return { success: false, message: "Sesi tidak valid. Silakan login ulang.", data: [] }

    await connectToDatabase()
    const query: Record<string, string> = { accountId: scope }
    if (branchId) query.branchId = branchId

    const staffList = await Staff.find(query, { name: 1, role: 1, branchId: 1 })
      .sort({ name: 1 })
      .lean()
    return {
      success: true,
      data: JSON.parse(JSON.stringify(staffList)),
    }
  } catch (error: unknown) {
    return { success: false, message: (error as Error).message, data: [] }
  }
}

function isBcryptHash(value: string): boolean {
  return /^\$2[aby]\$/.test(value)
}

async function verifyPin(pin: string, stored: string): Promise<{ valid: boolean; needsRehash: boolean }> {
  if (isBcryptHash(stored)) {
    return { valid: await bcrypt.compare(pin, stored), needsRehash: false }
  }
  // PIN lama tersimpan plaintext: bandingkan konstan-waktu lalu minta rehash.
  const a = Buffer.from(pin)
  const b = Buffer.from(stored)
  const valid = a.length === b.length && timingSafeEqual(a, b)
  return { valid, needsRehash: valid }
}

export async function staffLoginAction<T>(
  prevState: FormState<T>,
  formData: FormData
): Promise<FormState<T>> {
  try {
    await connectToDatabase()

    const staffId = formData.get("staffId") as string
    const pin = formData.get("pin") as string
    const accountSession = await getAccountSession()

    if (!accountSession) {
      return { success: false, message: "Sesi akun tidak valid. Login ulang dari halaman login." }
    }

    if (!staffId || !pin) return { success: false, message: "Pilih nama staff dan masukkan PIN." }

    const limit = checkRateLimit(`staff:${staffId}`)
    if (!limit.allowed) {
      return {
        success: false,
        message: `Terlalu banyak percobaan PIN salah. Coba lagi dalam ${Math.ceil(limit.retryAfterSeconds / 60)} menit.`,
      }
    }

    const staff = await Staff.findById(staffId).lean()
    if (!staff || staff.accountId !== accountSession.accountId) {
      recordFailedAttempt(`staff:${staffId}`)
      return { success: false, message: "Staff tidak ditemukan untuk akun ini." }
    }

    const { valid, needsRehash } = await verifyPin(pin, staff.pin)
    if (!valid) {
      recordFailedAttempt(`staff:${staffId}`)
      return { success: false, message: "PIN salah." }
    }

    clearAttempts(`staff:${staffId}`)

    if (needsRehash) {
      await Staff.findByIdAndUpdate(staff._id, { pin: await bcrypt.hash(pin, 10) })
    }

    const branch = await Branch.findOne(
      { _id: staff.branchId, accountId: staff.accountId },
      { name: 1 }
    ).lean()

    const staffModule = await resolveModule(staff.role, staff.accountId)

    const token = await signSession(
      {
        kind: "staff",
        sub: staff._id.toString(),
        accountId: staff.accountId,
        branchId: staff.branchId,
        staffId: staff._id.toString(),
        role: staff.role,
        module: staffModule,
      },
      STAFF_SESSION_TTL
    )

    const cookieStore = await cookies()
    cookieStore.set(SESSION_COOKIE.staff, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: STAFF_SESSION_TTL,
      path: "/",
    })

    const result: StaffLoginResponse = {
      _id: staff._id.toString(),
      name: staff.name,
      branchId: staff.branchId,
      branchName: branch?.name ?? "",
      accountId: staff.accountId,
      role: staff.role,
      module: staffModule,
    }

    return {
      success: true,
      message: `Selamat datang, ${staff.name}!`,
      result: result as T,
    }
  } catch (error: unknown) {
    return {
      success: false,
      message: error instanceof Error ? error.message : "Terjadi kesalahan",
    }
  }
}

export async function setModuleCookieAction(module: string) {
  if (!ALLOWED_MODULES.includes(module as (typeof ALLOWED_MODULES)[number])) {
    return { success: false, message: "Modul tidak dikenal." }
  }

  const session = await getStaffSession()
  if (!session) return { success: false, message: "Sesi staff tidak valid." }

  // Modul hanya bisa dipilih bila memang diizinkan oleh role.
  const assigned = await resolveModule(session.role || "", session.accountId)
  if (module !== assigned) {
    return { success: false, message: "Modul ini tidak diizinkan untuk role Anda." }
  }

  const token = await signSession(
    {
      kind: "staff",
      sub: session.sub,
      accountId: session.accountId,
      branchId: session.branchId,
      staffId: session.staffId || session.sub,
      role: session.role,
      module,
    },
    STAFF_SESSION_TTL
  )

  const cookieStore = await cookies()
  cookieStore.set(SESSION_COOKIE.staff, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: STAFF_SESSION_TTL,
    path: "/",
  })
  return { success: true }
}
