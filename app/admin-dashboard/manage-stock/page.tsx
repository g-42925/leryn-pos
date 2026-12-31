"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { Warehouse, Loader2, Send, Trash2, RefreshCw, X } from "lucide-react"
import useGlobalState from "@/store/global"
import { centralWasteAction, distributeStockAction, getCentralStockBatchesAction, getManageStockOverviewAction, getStockTransferHistoryAction } from "@/app/actions/manage-stock"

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

interface CentralBatchRow {
  _id: string
  batchNumber: string
  itemName: string
  originType: "purchase_receipt" | "legacy"
  poNumber: string
  supplier: string
  stockUnit: string
  usageUnit: string
  conversionValue: number
  receivedStockQty: number
  currentUsageQty: number
  receivedAt: string
  expirationDate: string | null
  status: "active" | "depleted"
  transferAllocations: Array<{
    transferId: string
    branchName: string
    status: "sent" | "received"
    sentUsageQty: number
    receivedUsageQty: number | null
  }>
}

interface TransferRow {
  _id: string
  itemName: string
  branchId: { _id: string; name: string } | null
  sentQuantity: number
  receivedQuantity: number | null
  stockUnit: string
  status: "sent" | "received"
  sentAt: string
}

function formatDistributionQuantity(value: number): string {
  return Number(value).toLocaleString("en-US", {
    minimumFractionDigits: 3,
    maximumFractionDigits: 3,
  })
}

export default function ManageStockPage() {
  const { accountId } = useGlobalState()
  const [items, setItems] = useState<PurchaseItemRow[]>([])
  const [branches, setBranches] = useState<BranchRow[]>([])
  const [branchStocks, setBranchStocks] = useState<BranchStockRow[]>([])
  const [transfers, setTransfers] = useState<TransferRow[]>([])
  const [centralBatches, setCentralBatches] = useState<CentralBatchRow[]>([])
  const [centralBatchTotal, setCentralBatchTotal] = useState(0)
  const [centralBatchPage, setCentralBatchPage] = useState(1)
  const [centralBatchItemFilter, setCentralBatchItemFilter] = useState("")
  const [loadingCentralBatches, setLoadingCentralBatches] = useState(false)
  const [selectedCentralBatch, setSelectedCentralBatch] = useState<CentralBatchRow | null>(null)
  const [stockBranchFilter, setStockBranchFilter] = useState("")
  const [loading, setLoading] = useState(true)
  const [refreshingTransfers, setRefreshingTransfers] = useState(false)
  const transferRefreshInFlight = useRef(false)
  const [error, setError] = useState("")
  const [saving, setSaving] = useState(false)

  const [distItemId, setDistItemId] = useState("")
  const [distBranchId, setDistBranchId] = useState("")
  const [distQty, setDistQty] = useState("")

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
      setTransfers(res.data.transfers || [])
    } catch (e) {
      console.error(e)
      setError("Gagal memuat data stok")
    } finally { setLoading(false) }
  }, [accountId])

  const loadCentralBatches = useCallback(async () => {
    if (!accountId) return
    setLoadingCentralBatches(true)
    try {
      const res = await getCentralStockBatchesAction(accountId, centralBatchPage, centralBatchItemFilter)
      if (!res.success) {
        setError(res.message || "Gagal memuat riwayat batch pusat.")
        return
      }
      setCentralBatches(res.data || [])
      setCentralBatchTotal(res.total || 0)
    } catch (e) {
      console.error(e)
      setError("Gagal memuat riwayat batch pusat.")
    } finally {
      setLoadingCentralBatches(false)
    }
  }, [accountId, centralBatchPage, centralBatchItemFilter])

  const refreshTransferHistory = useCallback(async () => {
    if (!accountId || transferRefreshInFlight.current) return
    transferRefreshInFlight.current = true
    setRefreshingTransfers(true)
    try {
      const res = await getStockTransferHistoryAction(accountId)
      if (!res.success) {
        setError(res.message || "Gagal memuat riwayat transfer.")
        return
      }
      setTransfers(res.data || [])
    } catch (e) {
      console.error(e)
      setError("Gagal memuat riwayat transfer.")
    } finally {
      transferRefreshInFlight.current = false
      setRefreshingTransfers(false)
    }
  }, [accountId])

  useEffect(() => { load() }, [load])
  useEffect(() => { void loadCentralBatches() }, [loadCentralBatches])

  useEffect(() => {
    if (!selectedCentralBatch) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSelectedCentralBatch(null)
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [selectedCentralBatch])

  useEffect(() => {
    if (!accountId) return
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === "visible") void refreshTransferHistory()
    }, 30_000)
    return () => window.clearInterval(intervalId)
  }, [accountId, refreshTransferHistory])

  const submitDistribute = async () => {
    if (!accountId) return
    setError("")
    setSaving(true)
    try {
      const res = await distributeStockAction(accountId, {
        purchaseItemId: distItemId,
        branchId: distBranchId,
        quantity: Number(distQty),
      })
      if (!res.success) { setError(res.message || "Terjadi kesalahan"); return }
      setDistItemId(""); setDistBranchId(""); setDistQty("")
      await load()
      await loadCentralBatches()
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
      await loadCentralBatches()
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
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-2">Pengiriman mengurangi stok pusat; stok cabang bertambah setelah cabang mengonfirmasi penerimaan. Hanya superadmin.</p>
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
          {distItem?.hasExpiry && <p className="text-xs text-slate-500 dark:text-slate-400">Batch dengan tanggal kadaluarsa terdekat akan dikirim lebih dahulu (FEFO).</p>}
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
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between gap-3">
          <span className="text-sm font-semibold text-slate-700 dark:text-slate-300">Riwayat Transfer</span>
          <button
            type="button"
            onClick={() => void refreshTransferHistory()}
            disabled={refreshingTransfers}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-900 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshingTransfers ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-left text-slate-600 dark:text-slate-300">
              <tr>
                <th className="px-4 py-3 font-semibold">Tanggal Kirim</th>
                <th className="px-4 py-3 font-semibold">Item</th>
                <th className="px-4 py-3 font-semibold">Cabang</th>
                <th className="px-4 py-3 font-semibold">Dikirim</th>
                <th className="px-4 py-3 font-semibold">Diterima aktual</th>
                <th className="px-4 py-3 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody>
              {transfers.length === 0 ? (
                <tr><td colSpan={6} className="px-4 py-6 text-center text-slate-500 dark:text-slate-400">Belum ada transfer stok.</td></tr>
              ) : transfers.map((transfer) => (
                <tr key={transfer._id} className="border-t border-slate-200 dark:border-slate-800">
                  <td className="px-4 py-3">{new Date(transfer.sentAt).toLocaleString("id-ID")}</td>
                  <td className="px-4 py-3 font-medium">{transfer.itemName}</td>
                  <td className="px-4 py-3">{transfer.branchId?.name || "—"}</td>
                  <td className="px-4 py-3">{transfer.sentQuantity.toLocaleString("id-ID", { maximumFractionDigits: 3 })} {transfer.stockUnit}</td>
                  <td className="px-4 py-3">{transfer.receivedQuantity === null ? "—" : `${transfer.receivedQuantity.toLocaleString("id-ID", { maximumFractionDigits: 3 })} ${transfer.stockUnit}`}</td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${transfer.status === "received" ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300" : "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300"}`}>
                      {transfer.status === "received" ? "Diterima" : "Menunggu"}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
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
          <span className="text-sm font-semibold text-slate-700 dark:text-slate-300">Batch Penerimaan Pusat</span>
          <div className="flex items-center gap-2">
            <select
              value={centralBatchItemFilter}
              onChange={(e) => { setCentralBatchItemFilter(e.target.value); setCentralBatchPage(1) }}
              aria-label="Filter item batch pusat"
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs"
            >
              <option value="">Semua item</option>
              {items.map((item) => <option key={item._id} value={item._id}>{item.name}</option>)}
            </select>
            <button
              type="button"
              onClick={() => void loadCentralBatches()}
              disabled={loadingCentralBatches}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingCentralBatches ? "animate-spin" : ""}`} />
              Refresh
            </button>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-left text-slate-600 dark:text-slate-300">
              <tr>
                <th className="px-4 py-3 font-semibold">Batch</th>
                <th className="px-4 py-3 font-semibold">Item / PO</th>
                <th className="px-4 py-3 font-semibold">Diterima</th>
                <th className="px-4 py-3 font-semibold">Sisa batch</th>
                <th className="px-4 py-3 font-semibold">Tanggal terima</th>
                <th className="px-4 py-3 font-semibold">Kadaluarsa</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold">Distribusi cabang</th>
              </tr>
            </thead>
            <tbody>
              {loadingCentralBatches ? (
                <tr><td colSpan={8} className="px-4 py-6 text-center text-slate-500"><Loader2 className="w-4 h-4 inline animate-spin" /> Memuat…</td></tr>
              ) : centralBatches.length === 0 ? (
                <tr><td colSpan={8} className="px-4 py-6 text-center text-slate-500 dark:text-slate-400">Belum ada batch penerimaan.</td></tr>
              ) : centralBatches.map((batch) => (
                <tr key={batch._id} className="border-t border-slate-200 dark:border-slate-800">
                  <td className="px-4 py-3 font-mono text-xs">{batch.batchNumber}</td>
                  <td className="px-4 py-3">
                    <div className="font-medium">{batch.itemName}</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {batch.originType === "legacy" ? "Stok lama (tanggal/PO tidak diketahui)" : `${batch.poNumber || "PO"} · ${batch.supplier || "Supplier tidak tercatat"}`}
                    </div>
                  </td>
                  <td className="px-4 py-3">{batch.receivedStockQty.toLocaleString("id-ID", { maximumFractionDigits: 3 })} {batch.stockUnit}</td>
                  <td className="px-4 py-3">
                    {(batch.currentUsageQty / batch.conversionValue).toLocaleString("id-ID", { maximumFractionDigits: 3 })} {batch.stockUnit}
                    <div className="text-xs text-slate-500 dark:text-slate-400">{batch.currentUsageQty.toLocaleString("id-ID", { maximumFractionDigits: 3 })} {batch.usageUnit}</div>
                  </td>
                  <td className="px-4 py-3">{batch.originType === "legacy" ? "Tidak diketahui" : new Date(batch.receivedAt).toLocaleDateString("id-ID")}</td>
                  <td className="px-4 py-3">{batch.expirationDate ? new Date(batch.expirationDate).toLocaleDateString("id-ID") : "Tidak diketahui / tidak berlaku"}</td>
                  <td className="px-4 py-3">{batch.status === "depleted" ? "Habis" : "Tersedia"}</td>
                  <td className="px-4 py-3">
                    {batch.transferAllocations.length === 0 ? (
                      <span className="text-slate-500 dark:text-slate-400">Belum dikirim</span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setSelectedCentralBatch(batch)}
                        className="inline-flex items-center rounded-lg border border-indigo-200 dark:border-indigo-500/30 bg-indigo-50 dark:bg-indigo-500/10 px-3 py-1.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-500/20 transition-colors"
                        aria-label={`Lihat distribusi ${batch.batchNumber} ke ${batch.transferAllocations.length} cabang`}
                      >
                        Lihat distribusi ({batch.transferAllocations.length})
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-between border-t border-slate-200 dark:border-slate-800 px-4 py-3 text-xs text-slate-500">
          <span>{centralBatchTotal.toLocaleString("id-ID")} batch</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCentralBatchPage((page) => Math.max(1, page - 1))}
              disabled={centralBatchPage <= 1 || loadingCentralBatches}
              className="rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 disabled:opacity-40"
            >
              Sebelumnya
            </button>
            <span>Halaman {centralBatchPage} / {Math.max(1, Math.ceil(centralBatchTotal / 50))}</span>
            <button
              type="button"
              onClick={() => setCentralBatchPage((page) => page + 1)}
              disabled={centralBatchPage * 50 >= centralBatchTotal || loadingCentralBatches}
              className="rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 disabled:opacity-40"
            >
              Berikutnya
            </button>
          </div>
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
      {selectedCentralBatch && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setSelectedCentralBatch(null)
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="central-batch-distribution-title"
            className="w-full max-w-2xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900"
          >
            <header className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-5 dark:border-slate-800">
              <div>
                <h2 id="central-batch-distribution-title" className="text-lg font-bold">Distribusi Batch ke Cabang</h2>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  {selectedCentralBatch.itemName} · Batch {selectedCentralBatch.batchNumber}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCentralBatch(null)}
                aria-label="Tutup detail distribusi"
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:hover:bg-slate-800 dark:hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </header>
            <div className="max-h-[65vh] overflow-y-auto p-6">
              <div className="mb-4 text-sm text-slate-500 dark:text-slate-400">
                Dikirim ke {selectedCentralBatch.transferAllocations.length} cabang
              </div>
              <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Cabang</th>
                      <th className="px-4 py-3 font-semibold">Dikirim</th>
                      <th className="px-4 py-3 font-semibold">Diterima</th>
                      <th className="px-4 py-3 font-semibold">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedCentralBatch.transferAllocations.map((allocation) => (
                      <tr key={allocation.transferId} className="border-t border-slate-200 dark:border-slate-800">
                        <td className="px-4 py-3 font-medium">{allocation.branchName}</td>
                        <td className="px-4 py-3">
                          {formatDistributionQuantity(allocation.sentUsageQty)} {selectedCentralBatch.usageUnit}
                        </td>
                        <td className="px-4 py-3">
                          {allocation.receivedUsageQty === null
                            ? "—"
                            : `${formatDistributionQuantity(allocation.receivedUsageQty)} ${selectedCentralBatch.usageUnit}`}
                        </td>
                        <td className="px-4 py-3">
                          <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${allocation.status === "received" ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300" : "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300"}`}>
                            {allocation.status === "received" ? "Diterima" : "Menunggu konfirmasi"}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            <footer className="flex justify-end border-t border-slate-200 px-6 py-4 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setSelectedCentralBatch(null)}
                className="rounded-lg bg-slate-100 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                Tutup
              </button>
            </footer>
          </section>
        </div>
      )}
    </div>
  )
}
