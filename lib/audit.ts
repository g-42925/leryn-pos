import AuditLog from "@/model/audit-log"

export interface AuditInput {
  accountId: string
  branchId?: string | null
  actorType?: "admin" | "staff" | "customer" | "system"
  actorId?: string
  actorName?: string
  action: string
  entity?: string
  entityId?: string
  details?: Record<string, unknown>
}

/**
 * Catat aksi penting ke audit trail. Tidak pernah melempar error supaya
 * kegagalan logging tidak membatalkan transaksi bisnis.
 */
export async function logAudit(input: AuditInput): Promise<void> {
  try {
    if (!input?.accountId || !input?.action) return
    await AuditLog.create({
      accountId: input.accountId,
      branchId: input.branchId || null,
      actorType: input.actorType || "system",
      actorId: input.actorId || "",
      actorName: input.actorName || "",
      action: input.action,
      entity: input.entity || "",
      entityId: input.entityId || "",
      details: input.details || {},
    })
  } catch (error) {
    console.error("[Audit] gagal mencatat:", (error as Error).message)
  }
}
