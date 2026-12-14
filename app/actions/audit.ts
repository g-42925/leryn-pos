"use server"

import { connectToDatabase } from "@/lib/mongodb"
import AuditLog from "@/model/audit-log"
import { guardBranch, UNAUTHORIZED } from "@/lib/action-guard"

export async function listAuditLogsAction(
  accountId: string,
  branchId: string,
  filters?: { action?: string; limit?: number }
) {
  try {
    const scope = await guardBranch(accountId, branchId)
    if (!scope) return UNAUTHORIZED

    await connectToDatabase()
    const query: Record<string, unknown> = { accountId }
    if (branchId) query.branchId = branchId
    if (filters?.action) query.action = filters.action

    const rows = await AuditLog.find(query)
      .sort({ createdAt: -1 })
      .limit(Math.min(filters?.limit || 200, 500))
      .lean()

    return { success: true, data: JSON.parse(JSON.stringify(rows)) }
  } catch (error: unknown) {
    return { success: false, message: (error as Error).message }
  }
}
