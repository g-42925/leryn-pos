"use client"

import { useCallback, useEffect, useState } from "react"
import { ScrollText, Loader2, RefreshCw } from "lucide-react"
import useGlobalState from "@/store/global"
import { getBranchesAction } from "@/app/actions/manage-branch"
import { listAuditLogsAction } from "@/app/actions/audit"

const ACTION_OPTIONS = [
  "payment.cash",
  "payment.qris_settled",
  "purchase_order.created",
  "purchase_order.received",
  "waste.created",
  "printer.created",
  "printer.updated",
  "reservation.created",
  "loyalty.adjusted",
]

const ACTION_STYLE: Record<string, string> = {
  "payment.cash": "bg-emerald-50 text-emerald-700",
  "payment.qris_settled": "bg-sky-50 text-sky-700",
  "purchase_order.created": "bg-indigo-50 text-indigo-700",
  "purchase_order.received": "bg-teal-50 text-teal-700",
  "waste.created": "bg-red-50 text-red-600",
  "printer.created": "bg-slate-100 text-slate-600",
  "printer.updated": "bg-slate-100 text-slate-600",
  "reservation.created": "bg-amber-50 text-amber-700",
  "loyalty.adjusted": "bg-yellow-50 text-yellow-700",
}

export default function AuditLogPage() {
  const { accountId, role, branch: userBranch, hasHydrated } = useGlobalState()
  const isSuperadmin = role === "superadmin"

  const [branches, setBranches] = useState<any[]>([])
  const [branchId, setBranchId] = useState("")
  const [action, setAction] = useState("")
  const [rows, setRows] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")

  useEffect(() => {
    if (!hasHydrated || !accountId) return
    getBranchesAction(accountId).then((res: any) => {
      if (!res.success) return
      setBranches(res.data || [])
      const initial = isSuperadmin ? res.data?.[0]?._id : userBranch
      if (initial) setBranchId(initial)
    })
  }, [accountId, hasHydrated, isSuperadmin, userBranch])

  const load = useCallback(async () => {
    if (!accountId || !branchId) return
    setLoading(true)
    setError("")
    const res: any = await listAuditLogsAction(accountId, branchId, { action: action || undefined })
    if (res.success) setRows(res.data)
    else setError(res.message)
    setLoading(false)
  }, [accountId, branchId, action])

  useEffect(() => {
    load()
  }, [load])

  if (!hasHydrated) return null

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight flex items-center gap-2">
            <ScrollText className="text-slate-700" /> Audit Trail
          </h1>
          <p className="text-sm text-slate-500 mt-1">Jejak aksi sensitif: pembayaran, stok, printer, dan loyalitas.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isSuperadmin && branches.length > 0 && (
            <select
              value={branchId}
              onChange={(e) => setBranchId(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold"
            >
              {branches.map((b) => (
                <option key={b._id} value={b._id}>{b.name}</option>
              ))}
            </select>
          )}
          <select
            value={action}
            onChange={(e) => setAction(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold"
          >
            <option value="">Semua aksi</option>
            {ACTION_OPTIONS.map((a) => (
              <option key={a} value={a}>{a}</option>
            ))}
          </select>
          <button onClick={load} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-bold text-slate-600">
            <RefreshCw size={14} /> Muat ulang
          </button>
        </div>
      </div>

      {error && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-600">{error}</p>}

      <section className="overflow-hidden rounded-2xl bg-white shadow-sm">
        {loading ? (
          <div className="flex items-center gap-2 p-6 text-sm text-slate-500">
            <Loader2 size={16} className="animate-spin" /> Memuat log…
          </div>
        ) : rows.length === 0 ? (
          <p className="p-6 text-sm text-slate-500">Belum ada aktivitas tercatat.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {rows.map((row) => (
              <li key={row._id} className="flex flex-wrap items-start justify-between gap-2 px-5 py-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${ACTION_STYLE[row.action] || "bg-slate-100 text-slate-600"}`}>
                      {row.action}
                    </span>
                    {row.entity && (
                      <span className="text-[11px] font-semibold text-slate-400">
                        {row.entity}{row.entityId ? ` · ${String(row.entityId).slice(-6)}` : ""}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-slate-600">
                    {row.actorType === "system" ? (row.actorName || "Sistem") : `${row.actorType}${row.actorId ? ` · ${row.actorId}` : ""}`}
                  </p>
                  {row.details && Object.keys(row.details).length > 0 && (
                    <p className="mt-0.5 break-all text-[11px] text-slate-400">
                      {Object.entries(row.details).map(([k, v]) => `${k}=${String(v)}`).join(" · ")}
                    </p>
                  )}
                </div>
                <span className="text-[11px] text-slate-400">
                  {new Date(row.createdAt).toLocaleString("id-ID", { dateStyle: "short", timeStyle: "short" })}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
