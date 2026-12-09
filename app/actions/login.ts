"use server"

import bcrypt from "bcrypt"

import { cookies } from "next/headers"
import { account } from "@/model/account"
import { connectToDatabase } from "@/lib/mongodb"
import { signSession, SESSION_COOKIE } from "@/lib/session"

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
    await connectToDatabase()

    const email = formData.get("email") as string
    const password = formData.get("password") as string

    if (!email || !password) return {
      success: false,
      message: "Email dan password wajib diisi!",
    }

    const user = await account.findOne({ email: email.trim().toLowerCase() }).lean()

    if (!user) return {
      success: false,
      message: "Email tidak terdaftar!",
    }

    const isPasswordValid = await bcrypt.compare(password, user.password)

    if (!isPasswordValid) return {
      success: false,
      message: "Password salah!",
    }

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
    return {
      success: false,
      message: error instanceof Error ? error.message : "",
    }
  }
}
