"use server"

import bcrypt from "bcrypt"

import { cookies } from "next/headers"
import { admin } from "@/model/admin"
import { connectToDatabase } from "@/lib/mongodb"
import { permission } from "@/model/permission"
import { role } from "@/model/role"
import { getAccountSession } from "@/lib/auth"
import { signSession, SESSION_COOKIE } from "@/lib/session"
import { checkRateLimit, clearAttempts, GENERIC_LOGIN_ERROR, recordFailedAttempt } from "@/lib/rate-limit"

export interface FormState<T> {
  success: boolean
  message: string
  result?: T
}

export interface LoginResponse {
  _id: string
  accountId: string
  name: string
  username: string
  role: string
  branch: string
  permissions: string[]
}

async function adminLoginAction<T>(prevState: FormState<T>, formData: FormData): Promise<FormState<T>> {
  try {
    await connectToDatabase()

    const uname = formData.get("username") as string
    const password = formData.get("password") as string
    const accountSession = await getAccountSession()

    if (!accountSession) {
      return { success: false, message: "Sesi akun tidak valid. Silakan login ulang." }
    }

    if (!uname || !password) return {
      success: false,
      message: "Credential tidak boleh kosong",
    }

    const limit = checkRateLimit(`admin:${accountSession.accountId}:${uname.trim()}`)
    if (!limit.allowed) {
      return {
        success: false,
        message: `Terlalu banyak percobaan gagal. Coba lagi dalam ${Math.ceil(limit.retryAfterSeconds / 60)} menit.`,
      }
    }

    const r = await admin.findOne({ username: uname.trim(), accountId: accountSession.accountId }).lean()

    if (!r) {
      recordFailedAttempt(`admin:${accountSession.accountId}:${uname.trim()}`)
      return {
        success: false,
        message: GENERIC_LOGIN_ERROR,
      }
    }

    const isPasswordValid = await bcrypt.compare(password, r.password)

    if (!isPasswordValid) {
      recordFailedAttempt(`admin:${accountSession.accountId}:${uname.trim()}`)
      return {
        success: false,
        message: GENERIC_LOGIN_ERROR,
      }
    }

    clearAttempts(`admin:${accountSession.accountId}:${uname.trim()}`)

    let permissionNames: string[] = []

    if (r.role === "superadmin") {
      const allPermissions = await permission.find().lean()
      permissionNames = allPermissions.map((p: { name: string }) => p.name)
    } else {
      const roleDoc = await role
        .findOne({ accountId: accountSession.accountId, name: r.role })
        .populate("permissions")
        .lean()
      const rolePermissions = (roleDoc as { permissions?: { name?: string }[] } | null)?.permissions || []
      permissionNames = rolePermissions
        .map((p) => p?.name)
        .filter((name): name is string => typeof name === "string")
    }

    const token = await signSession(
      {
        kind: "admin",
        sub: r._id.toString(),
        accountId: accountSession.accountId,
        role: r.role,
        branchId: r.branch ? r.branch.toString() : undefined,
        permissions: permissionNames,
      },
      60 * 60 * 24
    )

    const cookieStore = await cookies()
    cookieStore.set(SESSION_COOKIE.admin, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 60 * 60 * 24,
      path: "/",
    })

    const result: LoginResponse = {
      _id: r._id.toString(),
      accountId: accountSession.accountId,
      name: r.name,
      username: r.username,
      role: r.role,
      branch: r.branch ? r.branch.toString() : "",
      permissions: permissionNames,
    }

    return {
      success: true,
      message: "Login berhasil!",
      result: result as T
    }
  }
  catch (error: unknown) {
    return {
      success: false,
      message: error instanceof Error ? error.message : "",
    }
  }
}

export { adminLoginAction }
