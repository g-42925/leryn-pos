"use client"

import React, { useState, useEffect, useCallback } from "react"
import Link from "next/link"
import {
  ArrowLeft,
  ClipboardList,
  Loader2,
  RefreshCw,
  Pencil,
  X,
  Save,
  Filter,
  ArrowUpCircle,
  ArrowDownCircle,
  Calendar,
  Package,
  TriangleAlert,
  CheckCircle2
} from "lucide-react"
import useGlobalState from "@/store/global"
import { getInventoryTransactionsAction, updateInventoryTransactionAction } from "@/app/actions/manage-inventory-transactions"

// --------------------------------------------------------------------------
// Edit Modal — handles both Stock In and Stock Out
// --------------------------------------------------------------------------
function EditTransactionModal({
  transaction,
  onClose,
  onSaved
}: {
  transaction: any
  onClose: () => void
  onSaved: () => void
}) {
  const { accountId } = useGlobalState()
  const item = transaction.inventoryItemId
  const isIn = transaction.type === "in"

  const [amount, setAmount] = useState(String(transaction.amount))
  const [source, setSource] = useState(transaction.source || "")
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  const [success, setSuccess] = useState(false)

  const handleSave = async () => {
    const val = Number(amount)
    if (isNaN(val) || val <= 0) {
      setError("Jumlah harus lebih dari 0")
      return
    }
    if (isIn && !source.trim()) {
      setError("Sumber penerimaan wajib diisi")
      return
    }
    setSaving(true)
    setError("")
    const result = await updateInventoryTransactionAction(transaction._id, accountId!, val, source)
    setSaving(false)
    if (result.success) {
      setSuccess(true)
      setTimeout(() => {
        onSaved()
        onClose()
      }, 900)
    } else {
      setError(result.message || "Gagal menyimpan perubahan")
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl w-full max-w-md p-6 space-y-5 animate-fade-in-up">
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100">
              {isIn ? "Edit Penerimaan Stok" : "Edit Pengeluaran Stok"}
            </h3>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              {item?.name ?? "—"} &middot; {new Date(transaction.date).toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" })}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* Contextual notice */}
        {isIn ? (
          <div className="rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 px-4 py-3 flex items-start gap-2 text-sm text-amber-700 dark:text-amber-400">
            <TriangleAlert size={16} className="shrink-0 mt-0.5" />
            <span>
              Kuantitas tidak boleh dikurangi di bawah jumlah yang sudah <strong>terpakai</strong> dari penerimaan ini. Sistem akan menolak jika melanggar aturan tersebut.
            </span>
          </div>
        ) : (
          <div className="rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 px-4 py-3 flex items-start gap-2 text-sm text-rose-700 dark:text-rose-400">
            <TriangleAlert size={16} className="shrink-0 mt-0.5" />
            <span>
              Mengubah jumlah pengeluaran akan menyesuaikan total stok barang secara langsung. Pastikan angka yang dimasukkan sudah benar.
            </span>
          </div>
        )}

        {/* Fields */}
        <div className="space-y-4">
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              {isIn ? "Jumlah Penerimaan" : "Jumlah Pengeluaran"} ({item?.stockUnit ?? "—"})
            </label>
            <input
              type="number"
              value={amount}
              onChange={e => setAmount(e.target.value)}
              min={0.001}
              step="any"
              className={`w-full px-4 py-3 rounded-xl border bg-transparent outline-none transition-all text-sm ${
                isIn
                  ? "border-slate-300 dark:border-slate-700 focus:ring-2 focus:ring-indigo-500"
                  : "border-slate-300 dark:border-slate-700 focus:ring-2 focus:ring-rose-400"
              }`}
              disabled={saving || success}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              {isIn ? "Sumber Penerimaan" : "Penyebab Pengeluaran"}
              {!isIn && <span className="ml-1 font-normal normal-case text-slate-400">(opsional)</span>}
            </label>
            <input
              type="text"
              value={source}
              onChange={e => setSource(e.target.value)}
              placeholder={isIn ? "Contoh: Supplier A, Pembelian Pasar, Hibah..." : "Contoh: Rusak, Kadaluarsa, Dipakai koki..."}
              className={`w-full px-4 py-3 rounded-xl border bg-transparent outline-none transition-all text-sm ${
                isIn
                  ? "border-slate-300 dark:border-slate-700 focus:ring-2 focus:ring-indigo-500"
                  : "border-slate-300 dark:border-slate-700 focus:ring-2 focus:ring-rose-400"
              }`}
              disabled={saving || success}
            />
          </div>
        </div>

        {/* Error */}
        {error && (
          <div className="rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 px-4 py-3 flex items-start gap-2 text-sm text-red-700 dark:text-red-400">
            <TriangleAlert size={16} className="shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {/* Success */}
        {success && (
          <div className="rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 px-4 py-3 flex items-center gap-2 text-sm text-emerald-700 dark:text-emerald-400">
            <CheckCircle2 size={16} className="shrink-0" />
            <span>Transaksi berhasil diperbarui!</span>
          </div>
        )}

        {/* Actions */}
        <div className="flex justify-end gap-2 pt-1">
          <button
            onClick={onClose}
            disabled={saving || success}
            className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors disabled:opacity-50"
          >
            Batal
          </button>
          <button
            onClick={handleSave}
            disabled={saving || success}
            className={`px-5 py-2.5 rounded-xl text-white text-sm font-semibold transition-colors disabled:opacity-50 flex items-center gap-2 shadow-sm ${
              isIn ? "bg-indigo-600 hover:bg-indigo-700" : "bg-rose-600 hover:bg-rose-700"
            }`}
          >
            {saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
            Simpan
          </button>
        </div>
      </div>
    </div>
  )
}


// --------------------------------------------------------------------------
// Badge helpers
// --------------------------------------------------------------------------
function TypeBadge({ type }: { type: "in" | "out" }) {
  if (type === "in") {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/30">
        <ArrowUpCircle size={12} /> Penerimaan
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-500/30">
      <ArrowDownCircle size={12} /> Pengeluaran
    </span>
  )
}

// --------------------------------------------------------------------------
// Main Page
// --------------------------------------------------------------------------
export default function InventoryTransactionsPage() {
  const { accountId, role, hasHydrated, permission } = useGlobalState()
  const isSuperadmin = role === "superadmin"
  const canManageInventory = isSuperadmin || (permission && permission.includes("mengelola inventory"))

  const [transactions, setTransactions] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [filterType, setFilterType] = useState<"all" | "in" | "out">("in")
  const [editTarget, setEditTarget] = useState<any | null>(null)
  const [error, setError] = useState("")

  const loadData = useCallback(async () => {
    if (!accountId) return
    setLoading(true)
    setError("")
    try {
      const result = await getInventoryTransactionsAction(
        accountId,
        filterType === "all" ? undefined : filterType
      )
      if (result.success) {
        setTransactions(result.data || [])
      } else {
        setError(result.message || "Gagal memuat data")
      }
    } catch (e: any) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }, [accountId, filterType])

  useEffect(() => {
    if (hasHydrated && accountId) {
      loadData()
    } else if (hasHydrated && !accountId) {
      setLoading(false)
    }
  }, [accountId, hasHydrated, loadData])

  if (!hasHydrated || loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-slate-50 dark:bg-slate-950">
        <Loader2 className="animate-spin w-10 h-10 text-indigo-600" />
      </div>
    )
  }

  if (!accountId) {
    return (
      <div className="p-10 text-center text-red-500 font-bold">
        Error: Account ID tidak ditemukan. Harap login ulang.
      </div>
    )
  }

  return (
    <main className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-50 p-6 sm:p-10 font-sans w-full">
      <div className="max-w-5xl mx-auto space-y-8">

        {/* Header */}
        <header className="flex items-start justify-between gap-4">
          <div>
            <Link
              href="/admin-dashboard/manage-inventory"
              className="text-sm font-medium text-slate-500 hover:text-indigo-600 transition-colors flex items-center gap-1 mb-2"
            >
              <ArrowLeft size={16} /> Kembali ke Inventory
            </Link>
            <h1 className="text-4xl font-extrabold tracking-tight">Riwayat Transaksi Stok</h1>
            <p className="text-slate-500 dark:text-slate-400 mt-2">
              Catatan seluruh penerimaan &amp; pengeluaran stok inventory.
            </p>
          </div>
          <div className="h-14 w-14 bg-gradient-to-tr from-violet-500 to-indigo-500 rounded-2xl flex items-center justify-center text-white shadow-lg shrink-0 transform -rotate-3">
            <ClipboardList size={28} />
          </div>
        </header>

        {/* Toolbar */}
        <div className="flex flex-wrap items-center gap-3">
          {/* Filter tabs */}
          <div className="flex items-center bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-1 gap-1 shadow-sm">
            {(["all", "in", "out"] as const).map(f => (
              <button
                key={f}
                onClick={() => setFilterType(f)}
                className={`px-4 py-2 rounded-lg text-sm font-semibold transition-all ${filterType === f
                    ? "bg-indigo-600 text-white shadow-sm"
                    : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                  }`}
              >
                {f === "all" ? "Semua" : f === "in" ? "Penerimaan" : "Pengeluaran"}
              </button>
            ))}
          </div>

          <button
            onClick={loadData}
            className="ml-auto flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-indigo-600 hover:text-indigo-700 transition-colors"
          >
            <RefreshCw size={15} /> Refresh
          </button>
        </div>

        {/* Table */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm">
          {error && (
            <div className="p-4 text-sm text-red-500 border-b border-slate-200 dark:border-slate-800">{error}</div>
          )}
          {transactions.length === 0 ? (
            <div className="py-20 text-center space-y-2">
              <Package size={40} className="mx-auto text-slate-300 dark:text-slate-600" />
              <p className="text-slate-500 dark:text-slate-400 font-medium">Belum ada transaksi.</p>
              <p className="text-sm text-slate-400 dark:text-slate-500">Data akan muncul setelah ada stock in / out.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[700px]">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800">
                    <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider">Tanggal</th>
                    <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider">Barang</th>
                    <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider">Tipe</th>
                    <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider">Jumlah</th>
                    <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider">Sumber / Penyebab</th>
                    <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider w-[90px]"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {transactions.map((tx) => {
                    const item = tx.inventoryItemId
                    const dateStr = new Date(tx.date).toLocaleDateString("id-ID", {
                      day: "numeric",
                      month: "short",
                      year: "numeric"
                    })
                    const timeStr = new Date(tx.date).toLocaleTimeString("id-ID", {
                      hour: "2-digit",
                      minute: "2-digit"
                    })
                    const amtDisplay = item?.isContinuousWeight
                      ? `${Number(tx.amount).toFixed(2)} ${item?.stockUnit ?? ""}`
                      : `${Number(tx.amount)} ${item?.stockUnit ?? ""}`

                    return (
                      <tr key={tx._id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors group">
                        <td className="px-6 py-4">
                          <div className="flex flex-col">
                            <span className="font-medium text-sm">{dateStr}</span>
                            <span className="text-xs text-slate-400 flex items-center gap-1 mt-0.5">
                              <Calendar size={11} /> {timeStr}
                            </span>
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          <span className="font-semibold text-slate-800 dark:text-slate-100">
                            {item?.name ?? <span className="text-slate-400 italic">Item dihapus</span>}
                          </span>
                        </td>
                        <td className="px-6 py-4">
                          <TypeBadge type={tx.type} />
                        </td>
                        <td className="px-6 py-4 font-semibold">
                          <span className={tx.type === "in" ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"}>
                            {tx.type === "in" ? "+" : "−"}{amtDisplay}
                          </span>
                        </td>
                        <td className="px-6 py-4">
                          {tx.source ? (
                            tx.type === "in" ? (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-sm font-medium bg-indigo-50 dark:bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border border-indigo-100 dark:border-indigo-500/20">
                                {tx.source}
                              </span>
                            ) : (
                              <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-sm font-medium ${tx.isEditable === false ? 'bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-100 dark:border-amber-500/20' : 'bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-100 dark:border-rose-500/20'}`}>
                                {tx.isEditable === false && <Package size={13} />}
                                {tx.source}
                              </span>
                            )
                          ) : (
                            <span className="text-slate-400 dark:text-slate-600 italic text-sm">—</span>
                          )}
                        </td>
                        <td className="px-6 py-4">
                          {canManageInventory && tx.isEditable !== false ? (
                            <button
                              onClick={() => setEditTarget(tx)}
                              className={`opacity-0 group-hover:opacity-100 transition-opacity inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-transparent transition-colors ${
                                tx.type === "in"
                                  ? "bg-slate-100 dark:bg-slate-800 hover:bg-indigo-50 dark:hover:bg-indigo-500/10 text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 hover:border-indigo-200 dark:hover:border-indigo-500/30"
                                  : "bg-slate-100 dark:bg-slate-800 hover:bg-rose-50 dark:hover:bg-rose-500/10 text-slate-600 dark:text-slate-300 hover:text-rose-600 dark:hover:text-rose-400 hover:border-rose-200 dark:hover:border-rose-500/30"
                              }`}
                            >
                              <Pencil size={13} /> Edit
                            </button>
                          ) : (
                            tx.isEditable === false && (
                              <span className="text-xs text-slate-400 dark:text-slate-500 italic opacity-0 group-hover:opacity-100 transition-opacity">
                                Otomatis
                              </span>
                            )
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Summary footer */}
        {transactions.length > 0 && (
          <p className="text-center text-sm text-slate-400 dark:text-slate-500">
            Menampilkan {transactions.length} transaksi
          </p>
        )}
      </div>

      {/* Edit Modal */}
      {editTarget && (
        <EditTransactionModal
          transaction={editTarget}
          onClose={() => setEditTarget(null)}
          onSaved={loadData}
        />
      )}
    </main>
  )
}
