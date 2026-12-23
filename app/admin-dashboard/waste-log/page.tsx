"use client"

import { useCallback, useEffect, useState } from "react"
import { ScrollText, Loader2 } from "lucide-react"
import useGlobalState from "@/store/global"
import { listAllWasteLogsAction, listWasteLogsAction, undoWasteLogAction } from "@/app/actions/inventory-admin"

interface WasteRow {
  _id: string
  branchId: { _id: string; name: string } | string | null
  location: "branch" | "central"
  itemName: string
  quantity: number
  undoneQty?: number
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
  const [notice, setNotice] = useState("")
  const [undoQty, setUndoQty] = useState<Record<string, string>>({})
  const [undoingId, setUndoingId] = useState("")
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

  const remainingOf = (r: WasteRow) => Math.max(0, r.quantity - (r.undoneQty || 0))

  const handleUndo = async (r: WasteRow) => {
    if (!accountId || undoingId) return
    const remaining = remainingOf(r)
    const raw = undoQty[r._id]?.trim()
    const amount = raw ? Number(raw.replace(",", ".")) : remaining
    if (!Number.isFinite(amount) || amount <= 0) { setError("Jumlah undo harus lebih dari 0."); return }
    if (amount > remaining + 1e-9) { setError(`Jumlah undo melebihi sisa waste (sisa ${remaining.toLocaleString("id-ID", { maximumFractionDigits: 3 })} ${r.unit}).`); return }
    if (!window.confirm(`Batalkan ${amount.toLocaleString("id-ID", { maximumFractionDigits: 3 })} ${r.unit} waste ${r.itemName}? Stok akan dikembalikan.`)) return
    setError("")
    setNotice("")
    setUndoingId(r._id)
    try {
      const res = await undoWasteLogAction(accountId, r._id, amount)
      if (!res.success) { setError(res.message || "Gagal membatalkan waste"); return }
      setUndoQty((prev) => ({ ...prev, [r._id]: "" }))
      setNotice(`${amount.toLocaleString("id-ID", { maximumFractionDigits: 3 })} ${r.unit} ${r.itemName} dikembalikan ke stok.`)
      await load()
    } catch (e) {
      console.error(e)
      setError("Gagal membatalkan waste")
    } finally { setUndoingId("") }
  }

  const filtered = rows.filter(
    (r) => remainingOf(r) > 1e-9 && (filterLocation === "all" || r.location === filterLocation)
  )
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
      {notice && (
        <div className="p-4 bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-300 rounded-xl text-sm font-medium border border-emerald-200 dark:border-emerald-800">
          {notice}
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
              <th className="px-4 py-3 font-semibold">Aksi</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={7} className="px-4 py-6 text-center text-slate-500"><Loader2 className="w-4 h-4 inline animate-spin" /> Memuat…</td></tr>
            ) : filtered.length === 0 ? (
              <tr><td colSpan={7} className="px-4 py-6 text-center text-slate-500 dark:text-slate-400">Belum ada waste tercatat.</td></tr>
            ) : filtered.map((r) => (
              <tr key={r._id} className="border-t border-slate-200 dark:border-slate-800">
                <td className="px-4 py-3">{new Date(r.createdAt).toLocaleDateString("id-ID")}</td>
                <td className="px-4 py-3 font-medium">{r.itemName}</td>
                <td className="px-4 py-3">{branchName(r)}</td>
                <td className="px-4 py-3">
                  {remainingOf(r).toLocaleString("id-ID", { maximumFractionDigits: 3 })} {r.unit}
                  {(r.undoneQty || 0) > 0 && (
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Di-undo {(r.undoneQty || 0).toLocaleString("id-ID", { maximumFractionDigits: 3 })} {r.unit} dari {r.quantity.toLocaleString("id-ID", { maximumFractionDigits: 3 })} {r.unit}
                    </div>
                  )}
                </td>
                <td className="px-4 py-3">{REASON_LABELS[r.reason] || r.reason}</td>
                <td className="px-4 py-3">{r.costAmount.toLocaleString("id-ID", { maximumFractionDigits: 2 })}</td>
                <td className="px-4 py-3">
                  {remainingOf(r) <= 1e-9 ? (
                    <span className="text-xs text-slate-500 dark:text-slate-400">Sudah di-undo</span>
                  ) : (
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        inputMode="decimal"
                        min="0"
                        max={remainingOf(r)}
                        step="any"
                        value={undoQty[r._id] ?? ""}
                        onChange={(e) => setUndoQty((prev) => ({ ...prev, [r._id]: e.target.value }))}
                        placeholder={`Maks ${remainingOf(r).toLocaleString("id-ID", { maximumFractionDigits: 3 })}`}
                        aria-label={`Jumlah undo ${r.itemName}`}
                        disabled={undoingId === r._id}
                        className="w-28 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-slate-900 dark:text-slate-50 text-sm focus:ring-2 focus:ring-indigo-500 outline-none transition-all disabled:opacity-60"
                      />
                      <button
                        type="button"
                        onClick={() => handleUndo(r)}
                        disabled={undoingId === r._id}
                        className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 disabled:opacity-50 inline-flex items-center gap-1"
                      >
                        {undoingId === r._id && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        Undo
                      </button>
                    </div>
                  )}
                </td>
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
