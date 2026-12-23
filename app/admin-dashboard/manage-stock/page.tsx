"use client"

import { useCallback, useEffect, useState } from "react"
import { Warehouse, Loader2, Send, Trash2 } from "lucide-react"
import useGlobalState from "@/store/global"
import { centralWasteAction, distributeStockAction, getManageStockOverviewAction } from "@/app/actions/manage-stock"

interface PurchaseItemRow {
  _id: string
  name: string
  stockUnit: string
  usageUnit: string
  conversionValue: number
  isContinuousWeight: boolean
  hasExpiry: boolean
  centralUsageQty: number
  centralStockQty: number
  averageCostPerUsageUnit: number
}

interface BranchRow { _id: string; name: string }

interface BranchStockRow {
  _id: string
  name: string
  branchId: { _id: string; name: string } | null
  stockQty: number
  usageQty: number
  stockUnit: string
  usageUnit: string
  costPerUsageUnit: number
}

export default function ManageStockPage() {
  const { accountId } = useGlobalState()
  const [items, setItems] = useState<PurchaseItemRow[]>([])
  const [branches, setBranches] = useState<BranchRow[]>([])
  const [branchStocks, setBranchStocks] = useState<BranchStockRow[]>([])
  const [stockBranchFilter, setStockBranchFilter] = useState("")
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [saving, setSaving] = useState(false)

  const [distItemId, setDistItemId] = useState("")
  const [distBranchId, setDistBranchId] = useState("")
  const [distQty, setDistQty] = useState("")
  const [distExpiry, setDistExpiry] = useState("")

  const [wasteItemId, setWasteItemId] = useState("")
  const [wasteQty, setWasteQty] = useState("")
  const [wasteReason, setWasteReason] = useState<"expired" | "spoiled" | "damaged" | "overproduction" | "other">("spoiled")
  const [wasteNotes, setWasteNotes] = useState("")

  const load = useCallback(async () => {
    if (!accountId) return
    setLoading(true)
    try {
      const res = await getManageStockOverviewAction(accountId)
      if (!res.success) { setError(res.message || "Terjadi kesalahan"); return }
      setItems(res.data.items)
      setBranches(res.data.branches)
      setBranchStocks(res.data.branchStocks)
    } catch (e) {
      console.error(e)
      setError("Gagal memuat data stok")
    } finally { setLoading(false) }
  }, [accountId])

  useEffect(() => { load() }, [load])

  const submitDistribute = async () => {
    if (!accountId) return
    setError("")
    setSaving(true)
    try {
      const res = await distributeStockAction(accountId, {
        purchaseItemId: distItemId,
        branchId: distBranchId,
        quantity: Number(distQty),
        expirationDate: distExpiry || undefined,
      })
      if (!res.success) { setError(res.message || "Terjadi kesalahan"); return }
      setDistItemId(""); setDistBranchId(""); setDistQty(""); setDistExpiry("")
      await load()
    } finally { setSaving(false) }
  }

  const submitWaste = async () => {
    if (!accountId) return
    setError("")
    setSaving(true)
    try {
      const res = await centralWasteAction(accountId, {
        purchaseItemId: wasteItemId,
        quantity: Number(wasteQty),
        reason: wasteReason,
        notes: wasteNotes,
      })
      if (!res.success) { setError(res.message || "Terjadi kesalahan"); return }
      setWasteItemId(""); setWasteQty(""); setWasteNotes("")
      await load()
    } finally { setSaving(false) }
  }

  const distItem = items.find((i) => i._id === distItemId)
  const visibleBranchStocks = stockBranchFilter
    ? branchStocks.filter((s) => (s.branchId?._id || "") === stockBranchFilter)
    : []

  const fieldClass = "w-full px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-slate-900 dark:text-slate-50 placeholder:text-slate-400 focus:ring-2 focus:ring-indigo-500 outline-none transition-all"
  const cardClass = "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4"

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-50 p-6 sm:p-10 w-full">
      <div className="max-w-6xl mx-auto space-y-8">
      <div>
        <h1 className="text-3xl font-extrabold tracking-tight flex items-center gap-2"><Warehouse className="w-7 h-7" /> Manage Stock</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-2">Distribusikan stok pusat ke cabang dan buang stok pusat. Hanya superadmin.</p>
      </div>

      {error && (
        <div className="p-4 bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 rounded-xl text-sm font-medium border border-red-200 dark:border-red-800">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className={cardClass}>
          <h2 className="text-lg font-bold flex items-center gap-2"><Send className="w-5 h-5" /> Distribusi ke Cabang</h2>
          <select value={distItemId} onChange={(e) => setDistItemId(e.target.value)} className={fieldClass}>
            <option value="">Pilih item purchase</option>
            {items.map((i) => <option key={i._id} value={i._id}>{i.name} — stok pusat {i.centralStockQty.toLocaleString("id-ID", { maximumFractionDigits: 3 })} {i.stockUnit}</option>)}
          </select>
          <select value={distBranchId} onChange={(e) => setDistBranchId(e.target.value)} className={fieldClass}>
            <option value="">Pilih cabang</option>
            {branches.map((b) => <option key={b._id} value={b._id}>{b.name}</option>)}
          </select>
          <input value={distQty} onChange={(e) => setDistQty(e.target.value)} type="number" min="0" step={distItem?.isContinuousWeight ? "0.001" : "1"} placeholder={`Jumlah (${distItem?.stockUnit || "satuan stok"})`} className={fieldClass} />
          {distItem?.hasExpiry && (
            <input value={distExpiry} onChange={(e) => setDistExpiry(e.target.value)} type="date" className={fieldClass} />
          )}
          <button onClick={submitDistribute} disabled={saving || !distItemId || !distBranchId || !distQty} className="rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white px-5 py-2.5 text-sm font-semibold disabled:opacity-50 transition-colors flex items-center gap-2">
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : "Kirim ke Cabang"}
          </button>
        </div>

        <div className={cardClass}>
          <h2 className="text-lg font-bold flex items-center gap-2"><Trash2 className="w-5 h-5" /> Buang Stok Pusat (Waste)</h2>
          <select value={wasteItemId} onChange={(e) => setWasteItemId(e.target.value)} aria-label="Item purchase yang dibuang" className={fieldClass}>
            <option value="">Pilih item purchase</option>
            {items.map((i) => <option key={i._id} value={i._id}>{i.name} — sisa {i.centralStockQty.toLocaleString("id-ID", { maximumFractionDigits: 3 })} {i.stockUnit}</option>)}
          </select>
          <input value={wasteQty} onChange={(e) => setWasteQty(e.target.value)} type="number" min="0" step="0.001" aria-label="Jumlah waste" placeholder={`Jumlah (${items.find((i) => i._id === wasteItemId)?.usageUnit || "satuan pakai"})`} className={fieldClass} />
          <select value={wasteReason} onChange={(e) => setWasteReason(e.target.value as typeof wasteReason)} aria-label="Alasan waste" className={fieldClass}>
            <option value="expired">Kadaluarsa</option>
            <option value="spoiled">Busuk / rusak</option>
            <option value="damaged">Rusak (fisik)</option>
            <option value="overproduction">Overproduksi</option>
            <option value="other">Lainnya</option>
          </select>
          <input value={wasteNotes} onChange={(e) => setWasteNotes(e.target.value)} aria-label="Catatan waste" placeholder="Catatan (opsional)" className={fieldClass} />
          <button onClick={submitWaste} disabled={saving || !wasteItemId || !wasteQty} className="rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white px-5 py-2.5 text-sm font-semibold disabled:opacity-50 transition-colors flex items-center gap-2">
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : "Catat Waste Pusat"}
          </button>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-sm font-semibold text-slate-700 dark:text-slate-300">Stok Pusat</div>
        <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 dark:bg-slate-800/60 text-left text-slate-600 dark:text-slate-300">
            <tr>
              <th className="px-4 py-3 font-semibold">Item</th>
              <th className="px-4 py-3 font-semibold">Stok pusat</th>
              <th className="px-4 py-3 font-semibold">HPP rata-rata</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={3} className="px-4 py-6 text-center text-slate-500"><Loader2 className="w-4 h-4 inline animate-spin" /> Memuat…</td></tr>
            ) : items.length === 0 ? (
              <tr><td colSpan={3} className="px-4 py-6 text-center text-slate-500 dark:text-slate-400">Belum ada item purchase.</td></tr>
            ) : items.map((i) => (
              <tr key={i._id} className="border-t border-slate-200 dark:border-slate-800">
                <td className="px-4 py-3 font-medium">{i.name}</td>
                <td className="px-4 py-3">{i.centralStockQty.toLocaleString("id-ID", { maximumFractionDigits: 3 })} {i.stockUnit} ({i.centralUsageQty.toLocaleString("id-ID", { maximumFractionDigits: 3 })} {i.usageUnit})</td>
                <td className="px-4 py-3">{i.averageCostPerUsageUnit.toLocaleString("id-ID", { maximumFractionDigits: 2 })} / {i.usageUnit}</td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <span className="text-sm font-semibold text-slate-700 dark:text-slate-300">Stok Cabang</span>
          <select
            value={stockBranchFilter}
            onChange={(e) => setStockBranchFilter(e.target.value)}
            aria-label="Filter cabang stok"
            className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50 text-sm outline-none focus:ring-2 focus:ring-indigo-500"
          >
            <option value="">Pilih cabang…</option>
            {branches.map((b) => (
              <option key={b._id} value={b._id}>{b.name}</option>
            ))}
          </select>
        </div>
        <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 dark:bg-slate-800/60 text-left text-slate-600 dark:text-slate-300">
            <tr>
              <th className="px-4 py-3 font-semibold">Item</th>
              <th className="px-4 py-3 font-semibold">Cabang</th>
              <th className="px-4 py-3 font-semibold">Stok</th>
              <th className="px-4 py-3 font-semibold">HPP</th>
            </tr>
          </thead>
          <tbody>
            {!stockBranchFilter ? (
              <tr><td colSpan={4} className="px-4 py-6 text-center text-slate-500 dark:text-slate-400">Pilih cabang untuk melihat stok.</td></tr>
            ) : visibleBranchStocks.length === 0 ? (
              <tr><td colSpan={4} className="px-4 py-6 text-center text-slate-500 dark:text-slate-400">Belum ada stok cabang.</td></tr>
            ) : visibleBranchStocks.map((s, idx) => (
              <tr key={`${s._id}-${idx}`} className="border-t border-slate-200 dark:border-slate-800">
                <td className="px-4 py-3 font-medium">{s.name}</td>
                <td className="px-4 py-3">{s.branchId?.name || "—"}</td>
                <td className="px-4 py-3">{s.stockQty.toLocaleString("id-ID", { maximumFractionDigits: 3 })} {s.stockUnit}</td>
                <td className="px-4 py-3">{s.costPerUsageUnit.toLocaleString("id-ID", { maximumFractionDigits: 2 })} / {s.usageUnit}</td>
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
