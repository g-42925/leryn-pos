import { cookies } from "next/headers"
import { SESSION_COOKIE, verifySession, type SessionPayload } from "./session"

export async function getAccountSession(): Promise<SessionPayload | null> {
  const store = await cookies()
  const payload = await verifySession(store.get(SESSION_COOKIE.account)?.value)
  return payload?.kind === "account" ? payload : null
}

export async function getAdminSession(): Promise<SessionPayload | null> {
  const store = await cookies()
  const payload = await verifySession(store.get(SESSION_COOKIE.admin)?.value)
  return payload?.kind === "admin" ? payload : null
}

export async function getStaffSession(): Promise<SessionPayload | null> {
  const store = await cookies()
  const payload = await verifySession(store.get(SESSION_COOKIE.staff)?.value)
  return payload?.kind === "staff" ? payload : null
}

/**
 * Scope akun untuk aksi baca: sesi akun atau sesi staff yang valid.
 * accountId dari client hanya diterima bila cocok dengan sesi.
 */
export async function resolveAccountScope(accountId?: string): Promise<string | null> {
  const accountSession = await getAccountSession()
  if (accountSession && (!accountId || accountSession.accountId === accountId)) {
    return accountSession.accountId
  }
  const staffSession = await getStaffSession()
  if (staffSession && (!accountId || staffSession.accountId === accountId)) {
    return staffSession.accountId
  }
  return null
}

/**
 * Scope admin untuk aksi tulis di dashboard admin.
 */
export async function resolveAdminScope(accountId?: string): Promise<SessionPayload | null> {
  const accountSession = await getAccountSession()
  const adminSession = await getAdminSession()
  if (!accountSession || !adminSession) return null
  if (accountSession.accountId !== adminSession.accountId) return null
  if (accountId && accountId !== adminSession.accountId) return null
  return adminSession
}

export function isSuperadmin(session: SessionPayload): boolean {
  return session.role === "superadmin"
}

export function hasPermission(session: SessionPayload, permissionName: string): boolean {
  return isSuperadmin(session) || (session.permissions || []).includes(permissionName)
}

/**
 * Scope cabang untuk aksi baca: staff hanya cabangnya sendiri, admin/akun
 * boleh membaca cabang yang diminta, asalkan masih dalam akun yang sama.
 */
export async function resolveBranchAccess(
  accountId?: string,
  branchId?: string
): Promise<{ accountId: string; branchId: string } | null> {
  const staff = await getStaffSession()
  if (staff && staff.branchId) {
    if (accountId && accountId !== staff.accountId) return null
    if (branchId && branchId !== staff.branchId) return null
    return { accountId: staff.accountId, branchId: staff.branchId }
  }

  const admin = await resolveAdminScope(accountId)
  if (admin) {
    const effectiveBranch = branchId || admin.branchId
    if (!effectiveBranch) return null
    return { accountId: admin.accountId, branchId: effectiveBranch }
  }

  const account = await resolveAccountScope(accountId)
  if (account && branchId) return { accountId: account, branchId }
  return null
}
