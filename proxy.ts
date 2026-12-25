import { NextResponse, type NextRequest } from "next/server"
import { SESSION_COOKIE, verifySession } from "@/lib/session"

// Modul staff → segmen URL yang boleh diakses
const STAFF_MODULE_ROUTES: Record<string, string[]> = {
  cashier: ["cashier", "orders", "shift", "tables", "print", "kds-monitor", "bar-monitor"],
  waitress: ["orders", "tables", "shift", "print", "kds-monitor", "bar-monitor"],
  kitchen: ["kds", "kds-monitor", "print"],
  bar: ["bar", "bar-monitor"],
}

export default async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl
  const cookieValue = (name: string) => request.cookies.get(name)?.value

  const account = await verifySession(cookieValue(SESSION_COOKIE.account))
  const admin = await verifySession(cookieValue(SESSION_COOKIE.admin))
  const staff = await verifySession(cookieValue(SESSION_COOKIE.staff))

  const redirectTo = (path: string) => {
    const url = request.nextUrl.clone()
    url.pathname = path
    url.search = ""
    return NextResponse.redirect(url)
  }

  if (pathname === "/" || pathname === "/home" || pathname === "/login") {
    if (!account && pathname !== "/login") return redirectTo("/login")
    if (account && pathname === "/login") return redirectTo("/home")
    return NextResponse.next()
  }

  if (pathname.startsWith("/admin-login")) {
    if (!account) return redirectTo("/login")
    return NextResponse.next()
  }

  if (pathname.startsWith("/admin-dashboard")) {
    if (!account) return redirectTo("/login")
    if (!admin || admin.accountId !== account.accountId) return redirectTo("/admin-login")
    return NextResponse.next()
  }

  if (pathname.startsWith("/staff-login")) {
    return NextResponse.next()
  }

  if (pathname.startsWith("/staff-dashboard")) {
    if (!staff) return redirectTo("/staff-login")
    const segment = pathname.split("/")[2] || ""
    if (segment) {
      const allowed = STAFF_MODULE_ROUTES[staff.module || ""]
      if (!allowed || !allowed.includes(segment)) return redirectTo("/staff-dashboard")
    }
    return NextResponse.next()
  }

  return NextResponse.next()
}

export const config = {
  matcher: [
    "/",
    "/home",
    "/login",
    "/admin-login",
    "/admin-dashboard/:path*",
    "/staff-login",
    "/staff-dashboard/:path*",
  ],
}
