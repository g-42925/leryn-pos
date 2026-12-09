"use client"

import { useState, useTransition } from "react"
import { closeShiftAction } from "@/app/actions/manage-shift"
import { Clock, AlertTriangle, Loader2, X, CheckCircle2, TrendingUp, TrendingDown, Minus } from "lucide-react"

interface CloseShiftModalProps {
  shift: any
  onClose: () => void
  onShiftClosed: () => void
}

export function CloseShiftModal({ shift, onClose, onShiftClosed }: CloseShiftModalProps) {
  const [actualCash, setActualCash] = useState("")
  const [error, setError] = useState("")
  const [confirmed, setConfirmed] = useState(false)
  const [isPending, startTransition] = useTransition()
  const [now] = useState(() => Date.now())
  const [showTransactions, setShowTransactions] = useState<"in" | "out" | null>(null)

  const fmt = (n: number) =>
    new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(n)

  const handleCashChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value.replace(/\D/g, "")
    setActualCash(raw)
    setError("")
  }

  const formatDisplay = (val: string) => {
    if (!val) return ""
    return new Intl.NumberFormat("id-ID").format(Number(val))
  }

  const actualAmount = Number(actualCash) || 0
  const expectedCash = shift?.expectedCash ?? 0
  const difference = actualAmount - expectedCash

  const totalCashIn = (shift?.cashDrawerTransactions || [])
    .filter((t: any) => t.type === "in")
    .reduce((acc: number, t: any) => acc + t.amount, 0)
    
  const totalCashOut = (shift?.cashDrawerTransactions || [])
    .filter((t: any) => t.type === "out")
    .reduce((acc: number, t: any) => acc + t.amount, 0)

  const openedAt = shift?.openedAt ? new Date(shift.openedAt) : null
  const durationMs = openedAt ? now - openedAt.getTime() : 0
  const durationHours = Math.floor(durationMs / 3_600_000)
  const durationMinutes = Math.floor((durationMs % 3_600_000) / 60_000)

  const handleClose = () => {
    if (!actualCash && actualCash !== "0") {
      setError("Masukkan jumlah kas aktual di laci.")
      return
    }

    startTransition(async () => {
      const res = await closeShiftAction(shift._id, actualAmount)
      if (res.success) {
        setConfirmed(true)
        setTimeout(() => {
          onShiftClosed()
        }, 2000)
      } else {
        setError(res.message || "Gagal menutup shift.")
      }
    })
  }

  if (confirmed) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 backdrop-blur-sm">
        <div className="w-full max-w-sm mx-4 bg-white rounded-2xl shadow-2xl p-8 flex flex-col items-center text-center">
          <div className="w-16 h-16 bg-emerald-100 rounded-full flex items-center justify-center mb-4">
            <CheckCircle2 size={32} className="text-emerald-600" />
          </div>
          <h2 className="text-xl font-bold text-slate-800 mb-1">Shift Ditutup!</h2>
          <p className="text-slate-500 text-sm">Shift kasir berhasil ditutup. Halaman akan diperbarui…</p>
        </div>
      </div>
    )
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 backdrop-blur-sm p-4">
      <div className="w-full max-w-lg bg-white rounded-2xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-6 pt-5 pb-4 bg-gradient-to-br from-amber-500 to-orange-600 text-white flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-white/20 rounded-xl flex items-center justify-center shrink-0">
              <Clock size={20} />
            </div>
            <div>
              <h2 className="text-lg font-bold">Tutup Shift Kasir</h2>
              <p className="text-amber-100 text-xs mt-0.5">
                Durasi shift: {durationHours}j {durationMinutes}m
                {openedAt && ` · Dibuka ${openedAt.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })}`}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 bg-white/20 hover:bg-white/30 rounded-lg flex items-center justify-center transition-colors shrink-0 ml-4"
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* Ringkasan kas */}
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-slate-50 rounded-xl p-4">
                <p className="text-xs text-slate-500 font-medium mb-1">Modal Awal</p>
                <p className="font-bold text-slate-800">{fmt(shift?.startingCash ?? 0)}</p>
              </div>
              <div className="bg-slate-50 rounded-xl p-4">
                <p className="text-xs text-slate-500 font-medium mb-1">Kas Ekspektasi</p>
                <p className="font-bold text-slate-800">{fmt(expectedCash)}</p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <button
                onClick={() => setShowTransactions(showTransactions === "in" ? null : "in")}
                className={`border rounded-xl p-3 text-left transition-colors ${showTransactions === "in" ? "bg-emerald-100 border-emerald-300 ring-2 ring-emerald-500/20" : "bg-emerald-50 border-emerald-100 hover:bg-emerald-100"}`}
              >
                <p className="text-xs text-emerald-700 font-medium mb-0.5">Total Kas Masuk</p>
                <p className="font-bold text-emerald-800 text-sm">+{fmt(totalCashIn)}</p>
              </button>
              <button
                onClick={() => setShowTransactions(showTransactions === "out" ? null : "out")}
                className={`border rounded-xl p-3 text-left transition-colors ${showTransactions === "out" ? "bg-red-100 border-red-300 ring-2 ring-red-500/20" : "bg-red-50 border-red-100 hover:bg-red-100"}`}
              >
                <p className="text-xs text-red-700 font-medium mb-0.5">Total Kas Keluar</p>
                <p className="font-bold text-red-800 text-sm">-{fmt(totalCashOut)}</p>
              </button>
            </div>
            
            {showTransactions && (
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 max-h-40 overflow-y-auto animate-in slide-in-from-top-2 fade-in duration-200">
                <div className="flex items-center justify-between mb-2">
                  <h4 className="text-xs font-bold text-slate-700">
                    Rincian Kas {showTransactions === "in" ? "Masuk" : "Keluar"}
                  </h4>
                  <button onClick={() => setShowTransactions(null)} className="text-slate-400 hover:text-slate-600">
                    <X size={14} />
                  </button>
                </div>
                <ul className="space-y-2">
                  {(shift?.cashDrawerTransactions || [])
                    .filter((t: any) => t.type === showTransactions)
                    .map((t: any, idx: number) => (
                      <li key={idx} className="flex justify-between items-center text-xs border-b border-slate-100 pb-1.5 last:border-0 last:pb-0">
                        <span className="text-slate-600 flex-1 pr-2 truncate" title={t.reason}>{t.reason}</span>
                        <span className={`font-bold shrink-0 ${showTransactions === "in" ? "text-emerald-600" : "text-red-600"}`}>
                          {showTransactions === "in" ? "+" : "-"}{fmt(t.amount)}
                        </span>
                      </li>
                    ))}
                  {(shift?.cashDrawerTransactions || []).filter((t: any) => t.type === showTransactions).length === 0 && (
                    <li className="text-xs text-slate-400 italic text-center py-2">Tidak ada transaksi</li>
                  )}
                </ul>
              </div>
            )}
          </div>

          {/* Input kas aktual */}
          <div>
            <label htmlFor="actual-cash" className="block text-sm font-semibold text-slate-700 mb-2">
              Jumlah Kas Aktual di Laci
              <span className="text-red-500 ml-1">*</span>
            </label>
            <div className="relative">
              <span className="absolute inset-y-0 left-0 pl-4 flex items-center text-slate-500 font-semibold text-sm pointer-events-none">
                Rp
              </span>
              <input
                id="actual-cash"
                type="text"
                inputMode="numeric"
                autoFocus
                placeholder="0"
                value={formatDisplay(actualCash)}
                onChange={handleCashChange}
                onKeyDown={(e) => { if (e.key === "Enter") handleClose() }}
                className={`w-full pl-12 pr-4 py-3.5 border-2 rounded-xl text-base font-semibold text-slate-800 transition-colors outline-none focus:ring-2 focus:ring-amber-500/30 ${
                  error
                    ? "border-red-400 bg-red-50 focus:border-red-500"
                    : "border-slate-200 bg-slate-50 focus:border-amber-500 focus:bg-white"
                }`}
              />
            </div>
            {error && (
              <p className="mt-2 text-sm text-red-600 flex items-center gap-1.5">
                <X size={14} /> {error}
              </p>
            )}
          </div>

          {/* Selisih live */}
          {actualCash !== "" && (
            <div className={`rounded-xl p-4 flex items-center gap-3 ${
              difference === 0
                ? "bg-emerald-50 border border-emerald-100"
                : difference > 0
                ? "bg-blue-50 border border-blue-100"
                : "bg-red-50 border border-red-100"
            }`}>
              {difference === 0 ? (
                <Minus size={20} className="text-emerald-500 shrink-0" />
              ) : difference > 0 ? (
                <TrendingUp size={20} className="text-blue-500 shrink-0" />
              ) : (
                <TrendingDown size={20} className="text-red-500 shrink-0" />
              )}
              <div>
                <p className={`text-xs font-semibold mb-0.5 ${
                  difference === 0 ? "text-emerald-700" : difference > 0 ? "text-blue-700" : "text-red-700"
                }`}>
                  {difference === 0 ? "Kas Sesuai" : difference > 0 ? "Kas Lebih" : "Kas Kurang"}
                </p>
                <p className={`text-xl font-black ${
                  difference === 0 ? "text-emerald-800" : difference > 0 ? "text-blue-800" : "text-red-800"
                }`}>
                  {difference > 0 ? "+" : ""}{fmt(difference)}
                </p>
              </div>
            </div>
          )}

          {/* Warning */}
          <div className="bg-amber-50 border border-amber-100 rounded-xl p-3 flex items-start gap-2.5">
            <AlertTriangle size={16} className="text-amber-500 mt-0.5 shrink-0" />
            <p className="text-xs text-amber-700">
              Setelah shift ditutup, Anda tidak dapat melakukan transaksi baru hingga shift berikutnya dibuka.
            </p>
          </div>

          {/* Actions */}
          <div className="flex gap-3">
            <button
              onClick={onClose}
              className="flex-1 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-bold transition-colors"
            >
              Batal
            </button>
            <button
              id="btn-tutup-shift"
              onClick={handleClose}
              disabled={isPending}
              className="flex-1 py-3 bg-amber-500 hover:bg-amber-600 disabled:opacity-60 disabled:cursor-not-allowed text-white rounded-xl font-bold shadow-lg shadow-amber-500/25 transition-all flex items-center justify-center gap-2"
            >
              {isPending ? (
                <><Loader2 size={16} className="animate-spin" /> Menutup...</>
              ) : (
                <><Clock size={16} /> Tutup Shift</>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
