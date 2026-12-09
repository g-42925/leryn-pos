"use server"

import { cookies } from "next/headers"
import { SESSION_COOKIE } from "@/lib/session"

async function deleteAuthCookie() {
  const cookieStore = await cookies()
  cookieStore.delete(SESSION_COOKIE.account)
  cookieStore.delete(SESSION_COOKIE.admin)
  cookieStore.delete(SESSION_COOKIE.staff)
  cookieStore.delete("staff_module")
}

export {
  deleteAuthCookie
}
