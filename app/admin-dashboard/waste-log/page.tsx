"use client"

import { useCallback, useEffect, useState } from "react"
import { ScrollText, Loader2 } from "lucide-react"
import useGlobalState from "@/store/global"
import { listAllWasteLogsAction, listWasteLogsAction } from "@/app/actions/inventory-admin"

interface WasteRow {
  _id: string
  branchId: { _id: string; name: string } | string | null
  location: "branch" | "central"
  itemName: string
  quantity: number
  unit: string
  reason: string
  costAmount: number
  notes: string
  createdAt: string
}

const REASON_LABELS: Record<string, string> = {
  expired: "Kadaluarsa",
  spoiled: "Busuk / rusak",
  damaged: "Rusak fisik",
  overproduction: "Overproduksi",
  other: "Lainnya",
}

export default function WasteLogPage() {
  const { accountId, role, branch } = useGlobalState()
  const isSuperadmin = role === "superadmin"
  const [rows, setRows] = useState<WasteRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [filterLocation, setFilterLocation] = useState<"all" | "central" | "branch">("all")

  const load = useCallback(async () => {
    if (!accountId) return
    setLoading(true)
    try {
      const res = isSuperadmin
        ? await listAllWasteLogsAction(accountId)
        : await listWasteLogsAction(accountId, branch)
      if (!res.success) { setError(res.message || "Terjadi kesalahan"); return }
      setRows(res.data)
    } catch (e) {
      console.error(e)
      setError("Gagal memuat waste log")
    } finally { setLoading(false) }
  }, [accountId, isSuperadmin, branch])

  useEffect(() => { load() }, [load])

  const filtered = rows.filter((r) => filterLocation === "all" || r.location === filterLocation)
  const branchName = (r: WasteRow) =>
    r.location === "central" ? "Pusat" : typeof r.branchId === "object" && r.branchId ? r.branchId.name : "—"

  const fieldClass = "w-full px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-slate-900 dark:text-slate-50 focus:ring-2 focus:ring-indigo-500 outline-none transition-all disabled:opacity-60"

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-50 p-6 sm:p-10 w-full">
      <div className="max-w-6xl mx-auto space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight flex items-center gap-2"><ScrollText className="w-7 h-7" /> Waste Log</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-2">Riwayat pembuangan stok dari pusat dan seluruh cabang.</p>
        </div>
        <select value={filterLocation} onChange={(e) => setFilterLocation(e.target.value as typeof filterLocation)} className={fieldClass} disabled={!isSuperadmin}>
          <option value="all">Semua lokasi</option>
          <option value="central">Pusat</option>
          <option value="branch">Cabang</option>
        </select>
      </div>

      {error && (
        <div className="p-4 bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 rounded-xl text-sm font-medium border border-red-200 dark:border-red-800">
          {error}
        </div>
      )}

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
        <table className="w-full text-sm min-w-[640px]">
          <thead className="bg-slate-50 dark:bg-slate-800/60 text-left text-slate-600 dark:text-slate-300">
            <tr>
              <th className="px-4 py-3 font-semibold">Tanggal</th>
              <th className="px-4 py-3 font-semibold">Item</th>
              <th className="px-4 py-3 font-semibold">Lokasi</th>
              <th className="px-4 py-3 font-semibold">Jumlah</th>
              <th className="px-4 py-3 font-semibold">Alasan</th>
              <th className="px-4 py-3 font-semibold">Nilai</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={6} className="px-4 py-6 text-center text-slate-500"><Loader2 className="w-4 h-4 inline animate-spin" /> Memuat…</td></tr>
            ) : filtered.length === 0 ? (
              <tr><td colSpan={6} className="px-4 py-6 text-center text-slate-500 dark:text-slate-400">Belum ada waste tercatat.</td></tr>
            ) : filtered.map((r) => (
              <tr key={r._id} className="border-t border-slate-200 dark:border-slate-800">
                <td className="px-4 py-3">{new Date(r.createdAt).toLocaleDateString("id-ID")}</td>
                <td className="px-4 py-3 font-medium">{r.itemName}</td>
                <td className="px-4 py-3">{branchName(r)}</td>
                <td className="px-4 py-3">{r.quantity.toLocaleString("id-ID", { maximumFractionDigits: 3 })} {r.unit}</td>
                <td className="px-4 py-3">{REASON_LABELS[r.reason] || r.reason}</td>
                <td className="px-4 py-3">{r.costAmount.toLocaleString("id-ID", { maximumFractionDigits: 2 })}</td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      </div>
      </div>
    </div>
  )
}
