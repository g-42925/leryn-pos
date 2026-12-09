import { resolveAccountScope, resolveAdminScope, resolveBranchAccess } from "./auth"

/** Aksi baca: sesi akun atau staff yang cocok dengan accountId. */
export async function guardRead(accountId: string): Promise<string | null> {
  return resolveAccountScope(accountId)
}

/** Aksi tulis dashboard admin. */
export async function guardAdmin(accountId: string): Promise<string | null> {
  return (await resolveAdminScope(accountId))?.accountId ?? null
}

/** Aksi sensitif yang hanya boleh dilakukan superadmin. */
export async function guardSuperadmin(accountId: string): Promise<string | null> {
  const session = await resolveAdminScope(accountId)
  return session && session.role === "superadmin" ? session.accountId : null
}

/** Scope cabang: staff terkunci ke cabangnya, admin ke cabang yang diminta. */
export async function guardBranch(
  accountId: string,
  branchId: string
): Promise<{ accountId: string; branchId: string } | null> {
  return resolveBranchAccess(accountId, branchId)
}

export const UNAUTHORIZED = { success: false as const, message: "Sesi tidak valid atau tidak memiliki akses." }
