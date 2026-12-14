"use client"

import { useState, useEffect, useCallback } from "react"
import Link from "next/link"
import { ArrowLeft, Loader2, RefreshCw, Clock, AlertTriangle, ShieldAlert, X } from "lucide-react"
import { getOpenShiftsForAdminAction, forceCloseShiftAction } from "@/app/actions/manage-shift"

const formatRupiah = (value: number) =>
  new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(Number(value) || 0)

const formatDateTime = (value: string | Date | undefined) => {
  if (!value) return "-"
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value))
}

export default function AdminShiftPage() {
  const [shifts, setShifts] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [notice, setNotice] = useState("")
  const [activeShiftId, setActiveShiftId] = useState<string | null>(null)
  const [actualCash, setActualCash] = useState("")
  const [reason, setReason] = useState("")
  const [submitting, setSubmitting] = useState(false)

  const loadShifts = useCallback(async () => {
    setLoading(true)
    setError("")
    try {
      const res = await getOpenShiftsForAdminAction()
      if (res.success) {
        setShifts(res.data || [])
      } else {
        setError(res.message || "Gagal memuat shift terbuka.")
      }
    } catch (e: any) {
      setError(e?.message || "Gagal memuat shift terbuka.")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadShifts()
  }, [loadShifts])

  const openForceClose = (shift: any) => {
    setActiveShiftId(shift._id)
    setActualCash(String(shift.expectedCash ?? 0))
    setReason("")
    setNotice("")
    setError("")
  }

  const handleForceClose = async (shift: any) => {
    if (!reason.trim()) {
      setError("Alasan penutupan paksa wajib diisi.")
      return
    }
    const cash = Number(actualCash)
    if (!Number.isFinite(cash) || cash < 0) {
      setError("Uang aktual di laci harus berupa angka 0 atau lebih.")
      return
    }

    setSubmitting(true)
    setError("")
    try {
      const res = await forceCloseShiftAction(shift._id, cash, reason.trim())
      if (res.success) {
        setNotice(res.message || "Shift ditutup paksa.")
        setActiveShiftId(null)
        await loadShifts()
      } else {
        setError(res.message || "Gagal menutup shift.")
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 p-4 sm:p-8">
      <div className="max-w-4xl mx-auto">
        <div className="flex items-center justify-between gap-4 mb-8">
          <Link
            href="/admin-dashboard"
            className="inline-flex items-center gap-2 text-sm font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 transition-colors"
          >
            <ArrowLeft size={18} />
            Kembali
          </Link>
          <button
            onClick={loadShifts}
            disabled={loading}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-60 transition-colors"
          >
            <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
            Muat ulang
          </button>
        </div>

        <header className="mb-6">
          <h1 className="text-3xl font-black text-slate-800 dark:text-slate-100">Shift &amp; Kas</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Pantau shift yang masih terbuka dan tutup paksa bila kasir lupa menutup shift.
          </p>
        </header>

        {error && (
          <div className="mb-4 flex items-start gap-3 rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/50 p-4 text-sm font-medium text-red-600 dark:text-red-400">
            <AlertTriangle size={18} className="shrink-0 mt-0.5" />
            <span className="flex-1">{error}</span>
            <button onClick={() => setError("")} aria-label="Tutup pesan" className="text-red-400 hover:text-red-600">
              <X size={16} />
            </button>
          </div>
        )}

        {notice && (
          <div className="mb-4 rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/50 p-4 text-sm font-medium text-emerald-700 dark:text-emerald-400">
            {notice}
          </div>
        )}

        {loading ? (
          <div className="space-y-3">
            {[0, 1].map((i) => (
              <div key={i} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
                <div className="animate-pulse space-y-3">
                  <div className="h-4 w-40 rounded bg-slate-200 dark:bg-slate-800" />
                  <div className="h-3 w-64 rounded bg-slate-100 dark:bg-slate-800/70" />
                  <div className="h-10 w-full rounded-xl bg-slate-100 dark:bg-slate-800/70" />
                </div>
              </div>
            ))}
          </div>
        ) : shifts.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white/60 dark:bg-slate-900/40 p-12 text-center">
            <div className="mx-auto mb-4 h-14 w-14 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 flex items-center justify-center">
              <Clock size={26} />
            </div>
            <h2 className="text-lg font-bold text-slate-800 dark:text-slate-100">Semua shift sudah tertutup</h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              Tidak ada kas yang menggantung. Shift baru muncul di sini begitu kasir membuka shift.
            </p>
          </div>
        ) : (
          <ul className="space-y-3">
            {shifts.map((shift) => {
              const isOpen = activeShiftId === shift._id
              const diff = Number(shift.expectedCash || 0) - Number(shift.startingCash || 0)
              return (
                <li
                  key={shift._id}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-sm"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <p className="text-base font-bold text-slate-800 dark:text-slate-100">{shift.staffName}</p>
                      <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        {shift.branchName} · dibuka {formatDateTime(shift.openingTime || shift.createdAt)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-xs uppercase tracking-wider font-bold text-slate-400">Kas seharusnya</p>
                      <p className="text-lg font-black tabular-nums text-slate-800 dark:text-slate-100">{formatRupiah(shift.expectedCash)}</p>
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-2 text-xs font-semibold">
                    <span className="rounded-md bg-slate-100 dark:bg-slate-800 px-2.5 py-1 text-slate-600 dark:text-slate-300">
                      Modal awal {formatRupiah(shift.startingCash)}
                    </span>
                    <span className="rounded-md bg-slate-100 dark:bg-slate-800 px-2.5 py-1 text-slate-600 dark:text-slate-300">
                      Penjualan {formatRupiah(diff)}
                    </span>
                    <span
                      className={`rounded-md px-2.5 py-1 ${
                        shift.openOrderCount > 0
                          ? "bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400"
                          : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                      }`}
                    >
                      {shift.openOrderCount} pesanan terbuka
                    </span>
                  </div>

                  {!isOpen ? (
                    <div className="mt-5 flex justify-end">
                      <button
                        onClick={() => openForceClose(shift)}
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-sm font-bold text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-950/70 transition-colors"
                      >
                        <ShieldAlert size={16} />
                        Tutup Paksa
                      </button>
                    </div>
                  ) : (
                    <div className="mt-5 rounded-xl border border-red-200 dark:border-red-900 bg-red-50/70 dark:bg-red-950/30 p-4 space-y-3">
                      <div className="flex items-center justify-between gap-3">
                        <p className="text-sm font-bold text-slate-800 dark:text-slate-100">Tutup paksa shift</p>
                        <button
                          onClick={() => setActiveShiftId(null)}
                          disabled={submitting}
                          aria-label="Batal tutup paksa"
                          className="p-1.5 rounded-full text-slate-400 hover:text-slate-600 hover:bg-white dark:hover:bg-slate-800"
                        >
                          <X size={16} />
                        </button>
                      </div>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <div className="flex-1">
                          <label htmlFor={`cash-${shift._id}`} className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                            Uang aktual di laci (Rp)
                          </label>
                          <input
                            id={`cash-${shift._id}`}
                            type="number"
                            min={0}
                            step="any"
                            inputMode="decimal"
                            value={actualCash}
                            onChange={(e) => setActualCash(e.target.value)}
                            className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-semibold tabular-nums focus:ring-2 focus:ring-red-400 outline-none"
                          />
                        </div>
                        <div className="flex-[2]">
                          <label htmlFor={`reason-${shift._id}`} className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                            Alasan (wajib)
                          </label>
                          <input
                            id={`reason-${shift._id}`}
                            type="text"
                            value={reason}
                            onChange={(e) => setReason(e.target.value)}
                            placeholder="Contoh: kasir pulang tanpa tutup shift"
                            className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm focus:ring-2 focus:ring-red-400 outline-none"
                          />
                        </div>
                      </div>
                      <div className="flex items-center justify-between gap-3 flex-wrap">
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {shift.openOrderCount > 0
                            ? "Pesanan terbuka akan dipindah ke shift terbuka lain di cabang yang sama, bila ada."
                            : "Tidak ada pesanan terbuka pada shift ini."}
                        </p>
                        <button
                          onClick={() => handleForceClose(shift)}
                          disabled={submitting}
                          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-sm font-bold transition-colors"
                        >
                          {submitting ? <Loader2 size={16} className="animate-spin" /> : <ShieldAlert size={16} />}
                          Tutup Sekarang
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </div>
  )
}
