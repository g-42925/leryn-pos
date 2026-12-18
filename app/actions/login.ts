"use server"

import bcrypt from "bcrypt"

import { cookies } from "next/headers"
import { account } from "@/model/account"
import { connectToDatabase } from "@/lib/mongodb"
import { signSession, SESSION_COOKIE } from "@/lib/session"
import { checkRateLimit, clearAttempts, GENERIC_LOGIN_ERROR, recordFailedAttempt } from "@/lib/rate-limit"

export interface FormState<T> {
  success: boolean
  message: string
  result?: T
}

export interface LoginResponse {
  _id: string
  email: string
}

export async function loginAction<T>(prevState: FormState<T>, formData: FormData): Promise<FormState<T>> {
  try {
    const email = formData.get("email") as string
    const password = formData.get("password") as string

    if (!email || !password) return {
      success: false,
      message: "Email dan password wajib diisi!",
    }

    try {
      await connectToDatabase()
    } catch (error: unknown) {
      console.error("Login: gagal terhubung ke database:", error)
      return {
        success: false,
        message: "Server sedang tidak dapat terhubung ke database. Coba lagi beberapa saat lagi.",
      }
    }

    const limit = checkRateLimit(`account:${email.trim().toLowerCase()}`)
    if (!limit.allowed) {
      return {
        success: false,
        message: `Terlalu banyak percobaan gagal. Coba lagi dalam ${Math.ceil(limit.retryAfterSeconds / 60)} menit.`,
      }
    }

    const user = await account.findOne({ email: email.trim().toLowerCase() }).lean()

    // Pesan kesalahan seragam agar tidak membocorkan keberadaan akun.
    if (!user) {
      recordFailedAttempt(`account:${email.trim().toLowerCase()}`)
      return {
        success: false,
        message: GENERIC_LOGIN_ERROR,
      }
    }

    const isPasswordValid = await bcrypt.compare(password, user.password)

    if (!isPasswordValid) {
      recordFailedAttempt(`account:${email.trim().toLowerCase()}`)
      return {
        success: false,
        message: GENERIC_LOGIN_ERROR,
      }
    }

    clearAttempts(`account:${email.trim().toLowerCase()}`)

    const accountId = user._id.toString()
    const token = await signSession(
      { kind: "account", sub: accountId, accountId },
      60 * 60 * 24
    )

    const cookieStore = await cookies()
    cookieStore.set(SESSION_COOKIE.account, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 60 * 60 * 24,
      path: "/",
    })
    // Sesi admin/staff lama tidak lagi berlaku untuk akun yang baru login.
    cookieStore.delete(SESSION_COOKIE.admin)
    cookieStore.delete(SESSION_COOKIE.staff)
    cookieStore.delete("staff_module")

    const result: LoginResponse = {
      _id: accountId,
      email: user.email,
    }

    return {
      success: true,
      message: "Login berhasil!",
      result: result as T
    }
  }
  catch (error: unknown) {
    console.error("Login: kesalahan tak terduga:", error)
    return {
      success: false,
      message: "Terjadi kesalahan pada server. Coba lagi beberapa saat lagi.",
    }
  }
}
