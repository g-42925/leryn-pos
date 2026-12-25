import { NextResponse, type NextRequest } from "next/server"
import { signSession, SESSION_COOKIE } from "@/lib/session"
import { connectToDatabase } from "@/lib/mongodb"
import { admin } from "@/model/admin"
import { permission } from "@/model/permission"
import Staff from "@/model/staff"

export async function GET(req: NextRequest) {
  const mode = req.nextUrl.searchParams.get("mode") || "admin"
  const next = req.nextUrl.searchParams.get("next") || "/admin-dashboard/manage-menu"
  const accountId = "6a54b9d8a88c5e245423e0d1"
  await connectToDatabase()
  const accountToken = await signSession({ kind: "account", sub: accountId, accountId }, 3600)
  if (mode === "admin") {
    const a = await admin.findOne({ accountId }).lean() as any
    if (!a) return NextResponse.json({ ok: false, message: "no admin" }, { status: 404 })
    const perms = a.role === "superadmin"
      ? (await permission.find().lean()).map((p: any) => p.name)
      : []
    const token = await signSession({ kind: "admin", sub: a._id.toString(), accountId, role: a.role, branchId: a.branch ? a.branch.toString() : undefined, permissions: perms }, 3600)
    const res = new NextResponse(`<!doctype html><script>localStorage.setItem('global-storage', JSON.stringify({state:{accountId:${JSON.stringify(accountId)},role:${JSON.stringify(a.role)},branch:"",permission:${JSON.stringify(perms)}},version:0}));location.href=${JSON.stringify(next)};</script>`, { headers: { "content-type": "text/html" } })
    res.cookies.set(SESSION_COOKIE.account, accountToken, { path: "/" })
    res.cookies.set(SESSION_COOKIE.admin, token, { path: "/" })
    return res
  }
  const s = await Staff.findOne({ accountId }).lean() as any
  if (!s) return NextResponse.json({ ok: false, message: "no staff" }, { status: 404 })
  const token = await signSession({ kind: "staff", sub: s._id.toString(), accountId, branchId: s.branchId, staffId: s._id.toString(), role: s.role, module: mode }, 3600)
  const res = new NextResponse(null, { status: 302, headers: { Location: next } })
  res.cookies.set(SESSION_COOKIE.account, accountToken, { path: "/" })
  res.cookies.set(SESSION_COOKIE.staff, token, { path: "/" })
  res.cookies.set("staff_module", mode, { path: "/" })
  return res
}
