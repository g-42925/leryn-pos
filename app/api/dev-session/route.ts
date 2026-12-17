import { NextResponse } from "next/server"
import { signSession, SESSION_COOKIE } from "@/lib/session"

export async function GET() {
  const accountToken = await signSession({ kind: "account", sub: "6a54b9d8a88c5e245423e0d1", accountId: "6a54b9d8a88c5e245423e0d1" }, 3600)
  const staffToken = await signSession(
    { kind: "staff", sub: "6ab0980751b605391640bdd4", accountId: "6a54b9d8a88c5e245423e0d1", branchId: "6a7d8e0e9aa0726e341a518c", staffId: "6ab0980751b605391640bdd4", role: "Cashier", module: "waitress" },
    3600
  )
  const res = NextResponse.redirect(new URL("/staff-dashboard/tables", "http://127.0.0.1:3002"))
  res.cookies.set(SESSION_COOKIE.account, accountToken, { path: "/", httpOnly: true })
  res.cookies.set(SESSION_COOKIE.staff, staffToken, { path: "/", httpOnly: true })
  return res
}
