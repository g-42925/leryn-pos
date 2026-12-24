"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { ArrowLeft, Boxes, Check, Loader2, Plus, RefreshCw, MinusCircle, Undo2 } from "lucide-react"
import useGlobalState from "@/store/global"
import { getPreparedStocksAction, reducePreparedStockAction, setPreparedStockAdditionalAvailabilityAction, undoPreparedStockToRawAction } from "@/app/actions/prepared-stock"

interface SourceRawStock {
  _id: string
  name: string
  stockUnit: string
  usageUnit: string
  conversionValue: number
  yieldPercent: number
}

interface PreparedStockItem {
  _id: string
  name: string
  stockUnit: string
  usageUnit: string
  conversionValue: number
  usageQty: number
  stockQty: number
  costPerUsageUnit: number
  availableAsAdditional?: boolean
  branchId?: { _id: string; name: string } | string | null
  sourceRawStock?: SourceRawStock | null
}

function formatNumber(value: number) {
  return value.toLocaleString("id-ID", { maximumFractionDigits: 4 })
}

function formatRupiah(value: number) {
  return `Rp${value.toLocaleString("id-ID", { maximumFractionDigits: 2 })}`
}

export default function PreparedStockPage() {
  const { accountId } = useGlobalState()
  const [items, setItems] = useState<PreparedStockItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [reducingId, setReducingId] = useState<string | null>(null)
  const [amount, setAmount] = useState("")
  const [reduceUnit, setReduceUnit] = useState("")
  const [reason, setReason] = useState("")
  const [undoingId, setUndoingId] = useState<string | null>(null)
  const [undoAmount, setUndoAmount] = useState("")
  const [undoUnit, setUndoUnit] = useState("")
  const [undoReason, setUndoReason] = useState("")
  const [notice, setNotice] = useState("")
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    if (!accountId) return
    setLoading(true)
    setError("")
    try {
      const res = await getPreparedStocksAction(accountId)
      if (!res.success) {
        setError(res.message || "Gagal memuat prepared stock")
        return
      }
      setItems(res.data as PreparedStockItem[])
    } catch (e) {
      console.error(e)
      setError("Gagal memuat prepared stock")
    } finally {
      setLoading(false)
    }
  }, [accountId])

  useEffect(() => {
    load()
  }, [load])

  const submitReduce = async (item: PreparedStockItem) => {
    if (!accountId) return
    setError("")
    setSaving(true)
    try {
      const res = await reducePreparedStockAction(accountId, item._id, Number(amount), reason, reduceUnit || item.usageUnit)
      if (!res.success) {
        setError(res.message || "Gagal mengurangi prepared stock")
        return
      }
      setReducingId(null)
      setAmount("")
      setReduceUnit("")
      setReason("")
      await load()
    } finally {
      setSaving(false)
    }
  }

  const toggleAdditional = async (item: PreparedStockItem) => {
    if (!accountId) return
    setError("")
    setNotice("")
    try {
      const res = await setPreparedStockAdditionalAvailabilityAction(item._id, accountId, !item.availableAsAdditional)
      if (!res.success) {
        setError(res.message || "Gagal mengubah status additional menu.")
        return
      }
      await load()
    } catch (e) {
      console.error(e)
      setError("Gagal mengubah status additional menu.")
    }
  }

  const submitUndo = async (item: PreparedStockItem) => {
    if (!accountId) return
    setError("")
    setNotice("")
    setSaving(true)
    try {
      const res = await undoPreparedStockToRawAction(
        accountId,
        item._id,
        Number(undoAmount),
        undoUnit || item.sourceRawStock?.usageUnit,
        undoReason
      )
      if (!res.success) {
        setError(res.message || "Gagal mengembalikan raw stock")
        return
      }
      setUndoingId(null)
      setUndoAmount("")
      setUndoUnit("")
      setUndoReason("")
      setNotice(res.message || "Raw stock berhasil dikembalikan")
      await load()
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-50 p-4 sm:p-10 w-full">
      <div className="max-w-6xl mx-auto space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
          <div>
            <Link
              href="/admin-dashboard"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-teal-600 dark:hover:text-teal-400 transition-colors min-h-11"
            >
              <ArrowLeft className="w-4 h-4" /> Kembali
            </Link>
            <h1 className="text-3xl font-extrabold tracking-tight flex items-center gap-2 mt-2">
              <Boxes className="w-7 h-7 text-teal-600 dark:text-teal-400" /> Prepared Stock
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300 mt-2 max-w-2xl">
              Stok bahan siap pakai per cabang hasil konversi dari raw stock di halaman Raw Stock. HPP mengikuti harga prepared ingredient.
            </p>
          </div>
          <button
            type="button"
            onClick={load}
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors min-h-11"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} /> Muat ulang
          </button>
        </div>

        {error && (
          <div className="p-4 bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 rounded-xl text-sm font-medium border border-red-200 dark:border-red-800">
            {error}
          </div>
        )}
        {notice && (
          <div className="p-4 bg-teal-50 dark:bg-teal-900/20 text-teal-700 dark:text-teal-300 rounded-xl text-sm font-medium border border-teal-200 dark:border-teal-800">
            {notice}
          </div>
        )}

        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold">Daftar Prepared Stock</h2>
          <span className="text-sm text-slate-600 dark:text-slate-300 tabular-nums">{items.length} item</span>
        </div>

        {loading ? (
          <div className="space-y-3" aria-label="Memuat prepared stock">
            {[0, 1, 2].map((i) => (
              <div key={i} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 animate-pulse space-y-3">
                <div className="h-5 w-40 bg-slate-200 dark:bg-slate-800 rounded" />
                <div className="h-4 w-64 bg-slate-200 dark:bg-slate-800 rounded" />
              </div>
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 rounded-2xl p-10 text-center space-y-2">
            <Boxes className="w-10 h-10 mx-auto text-slate-300 dark:text-slate-600" />
            <p className="font-semibold">Belum ada prepared stock</p>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Ubah item raw stock menjadi prepared stock dari halaman Raw Stock.
            </p>
            <Link
              href="/admin-dashboard/manage-inventory"
              className="inline-flex items-center justify-center rounded-xl bg-teal-600 hover:bg-teal-700 text-white px-4 py-2.5 text-sm font-semibold transition-colors min-h-11 mt-2"
            >
              Buka Raw Stock
            </Link>
          </div>
        ) : (
          <div className="space-y-3">
            {items.map((item) => {
              const branchName = item.branchId && typeof item.branchId === "object" ? item.branchId.name : "-"
              const isReducing = reducingId === item._id
              const isUndoing = undoingId === item._id
              const raw = item.sourceRawStock
              const undoUnitSelected = undoUnit || raw?.usageUnit || ""
              const undoQty = Number(undoAmount)
              const rawInUsage = raw && Number.isFinite(undoQty) && undoQty > 0
                ? (undoUnitSelected === raw.stockUnit && raw.stockUnit !== raw.usageUnit ? undoQty * raw.conversionValue : undoQty)
                : 0
              const preparedPreview = raw ? rawInUsage * raw.yieldPercent / 100 : 0
              const canUndo = !!raw && Number(item.usageQty) > 0
              return (
                <div key={item._id} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <div className="space-y-1.5">
                      <h3 className="font-bold text-base">{item.name}</h3>
                      <p className="text-sm text-slate-600 dark:text-slate-300 tabular-nums">
                        Stok: <span className="font-semibold text-slate-900 dark:text-slate-50">{formatNumber(Number(item.stockQty) || 0)} {item.stockUnit}</span>
                      </p>
                      <p className="text-sm text-teal-700 dark:text-teal-400 tabular-nums">
                        HPP <span className="font-semibold">{formatRupiah(Number(item.costPerUsageUnit) || 0)}</span> / {item.usageUnit}
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-300">Cabang: {branchName}</p>
                    </div>
                    <div className="shrink-0 flex flex-wrap gap-2">
                      <button
                        type="button"
                        aria-pressed={Boolean(item.availableAsAdditional)}
                        aria-label={`${item.availableAsAdditional ? "Nonaktifkan" : "Aktifkan"} ${item.name} sebagai additional menu`}
                        title={item.availableAsAdditional ? "Additional menu: aktif" : "Jadikan additional menu"}
                        onClick={() => toggleAdditional(item)}
                        className={`inline-flex items-center justify-center rounded-xl border px-3 py-2.5 min-h-11 min-w-11 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                          item.availableAsAdditional
                            ? "bg-amber-50 dark:bg-amber-500/10 hover:bg-amber-100 dark:hover:bg-amber-500/20 text-amber-600 dark:text-amber-400 border-amber-200 dark:border-amber-500/30"
                            : "bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                        }`}
                      >
                        {item.availableAsAdditional ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                      </button>
                      {!isReducing && raw && (
                        <button
                          type="button"
                          onClick={() => {
                            setUndoingId(isUndoing ? null : item._id)
                            setReducingId(null)
                            setUndoAmount(""); setUndoUnit(""); setUndoReason("")
                            setError(""); setNotice("")
                          }}
                          disabled={!canUndo}
                          title={canUndo ? `Kembalikan raw stock ${raw.name}` : "Stok prepared kosong"}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-teal-200 dark:border-teal-900 px-3 py-2.5 text-sm font-semibold text-teal-700 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-900/20 disabled:opacity-50 disabled:cursor-not-allowed transition-colors min-h-11"
                        >
                          <Undo2 className="w-4 h-4" /> Undo ke Raw
                        </button>
                      )}
                      {!isReducing && (
                        <button
                          type="button"
                          onClick={() => {
                            setReducingId(item._id)
                            setUndoingId(null)
                            setAmount(""); setReduceUnit(""); setReason("")
                            setError(""); setNotice("")
                          }}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 dark:border-rose-900 px-3 py-2.5 text-sm font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-900/20 transition-colors min-h-11"
                        >
                          <MinusCircle className="w-4 h-4" /> Kurangi
                        </button>
                      )}
                    </div>
                  </div>
                  {isReducing && (
                    <div className="mt-4 flex flex-col sm:flex-row sm:items-center gap-2">
                      <input
                        aria-label={`Jumlah pengurangan ${item.name}`}
                        type="number"
                        min="0"
                        step="any"
                        value={amount}
                        onChange={(e) => setAmount(e.target.value)}
                        placeholder={`Jml (${reduceUnit || item.usageUnit})`}
                        className="w-full sm:w-40 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm tabular-nums focus:ring-2 focus:ring-teal-500 outline-none min-h-11"
                      />
                      {item.stockUnit !== item.usageUnit && (
                        <select
                          aria-label={`Satuan pengurangan ${item.name}`}
                          value={reduceUnit || item.usageUnit}
                          onChange={(e) => setReduceUnit(e.target.value)}
                          className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm focus:ring-2 focus:ring-teal-500 outline-none min-h-11"
                        >
                          <option value={item.usageUnit}>{item.usageUnit}</option>
                          <option value={item.stockUnit}>{item.stockUnit}</option>
                        </select>
                      )}
                      <input
                        aria-label={`Alasan pengurangan ${item.name}`}
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                        placeholder="Alasan (opsional)"
                        className="w-full sm:w-56 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm focus:ring-2 focus:ring-teal-500 outline-none min-h-11"
                      />
                      <button
                        type="button"
                        onClick={() => submitReduce(item)}
                        disabled={saving}
                        className="inline-flex items-center justify-center gap-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white px-4 py-2.5 text-sm font-semibold disabled:opacity-50 transition-colors min-h-11"
                      >
                        {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                        Simpan
                      </button>
                      <button
                        type="button"
                        onClick={() => setReducingId(null)}
                        className="inline-flex items-center justify-center rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2.5 text-sm font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors min-h-11"
                      >
                        Batal
                      </button>
                    </div>
                  )}
                  {isUndoing && raw && (
                    <div className="mt-4 space-y-2">
                      <p className="text-xs text-slate-600 dark:text-slate-300">
                        Kembalikan sebagian raw stock <span className="font-semibold">{raw.name}</span> yang tidak jadi dipakai. Prepared stock berkurang sesuai yield {formatNumber(raw.yieldPercent)}%.
                      </p>
                      <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                        <input
                          aria-label={`Jumlah raw stock yang dikembalikan ${raw.name}`}
                          type="number"
                          min="0"
                          step="any"
                          value={undoAmount}
                          onChange={(e) => setUndoAmount(e.target.value)}
                          placeholder={`Jml raw (${undoUnitSelected})`}
                          className="w-full sm:w-40 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm tabular-nums focus:ring-2 focus:ring-teal-500 outline-none min-h-11"
                        />
                        {raw.stockUnit !== raw.usageUnit && (
                          <select
                            aria-label={`Satuan raw stock yang dikembalikan ${raw.name}`}
                            value={undoUnitSelected}
                            onChange={(e) => setUndoUnit(e.target.value)}
                            className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm focus:ring-2 focus:ring-teal-500 outline-none min-h-11"
                          >
                            <option value={raw.usageUnit}>{raw.usageUnit}</option>
                            <option value={raw.stockUnit}>{raw.stockUnit}</option>
                          </select>
                        )}
                        <input
                          aria-label={`Alasan undo ${item.name}`}
                          value={undoReason}
                          onChange={(e) => setUndoReason(e.target.value)}
                          placeholder="Alasan (opsional)"
                          className="w-full sm:w-56 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm focus:ring-2 focus:ring-teal-500 outline-none min-h-11"
                        />
                        <button
                          type="button"
                          onClick={() => submitUndo(item)}
                          disabled={saving || preparedPreview <= 0}
                          className="inline-flex items-center justify-center gap-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white px-4 py-2.5 text-sm font-semibold disabled:opacity-50 transition-colors min-h-11"
                        >
                          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Undo2 className="w-4 h-4" />}
                          Kembalikan
                        </button>
                        <button
                          type="button"
                          onClick={() => setUndoingId(null)}
                          className="inline-flex items-center justify-center rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2.5 text-sm font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors min-h-11"
                        >
                          Batal
                        </button>
                      </div>
                      {preparedPreview > 0 && (
                        <p className="text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                          Prepared stock akan berkurang {formatNumber(preparedPreview)} {item.usageUnit}.
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
