"use client"

import { useState, useTransition } from "react"
import { addCashDrawerTransactionAction } from "@/app/actions/manage-shift"
import { Banknote, ArrowDownToLine, ArrowUpFromLine, Loader2, X } from "lucide-react"
import { useRouter } from "next/navigation"

interface CashManagementModalProps {
  shiftId: string
  onClose: () => void
}

export function CashManagementModal({ shiftId, onClose }: CashManagementModalProps) {
  const router = useRouter()
  const [type, setType] = useState<"in" | "out">("out")
  const [amount, setAmount] = useState("")
  const [reason, setReason] = useState("")
  const [error, setError] = useState("")
  const [isPending, startTransition] = useTransition()

  const handleAmountChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value.replace(/\D/g, "")
    setAmount(raw)
    setError("")
  }

  const formatDisplay = (val: string) => {
    if (!val) return ""
    return new Intl.NumberFormat("id-ID").format(Number(val))
  }

  const handleSubmit = () => {
    const numAmount = Number(amount)
    if (!numAmount || numAmount <= 0) {
      setError("Masukkan jumlah uang yang valid.")
      return
    }
    if (!reason.trim()) {
      setError("Masukkan alasan/keterangan transaksi.")
      return
    }

    startTransition(async () => {
      const res = await addCashDrawerTransactionAction(shiftId, type, numAmount, reason)
      if (res.success) {
        router.refresh()
        onClose()
      } else {
        setError(res.message || "Gagal mencatat transaksi.")
      }
    })
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 backdrop-blur-sm p-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl overflow-hidden">
        <div className="px-6 pt-5 pb-4 bg-gradient-to-br from-indigo-500 to-blue-600 text-white flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-white/20 rounded-xl flex items-center justify-center shrink-0">
              <Banknote size={20} />
            </div>
            <div>
              <h2 className="text-lg font-bold">Manajemen Kas</h2>
              <p className="text-indigo-100 text-xs mt-0.5">
                Catat uang masuk / keluar (kembalian, dll)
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

        <div className="p-6 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <button
              onClick={() => { setType("out"); setError(""); }}
              className={`py-3 rounded-xl border-2 flex items-center justify-center gap-2 font-bold transition-colors ${
                type === "out"
                  ? "border-red-500 bg-red-50 text-red-700"
                  : "border-slate-100 text-slate-500 hover:bg-slate-50"
              }`}
            >
              <ArrowUpFromLine size={18} className={type === "out" ? "text-red-500" : ""} />
              Kas Keluar
            </button>
            <button
              onClick={() => { setType("in"); setError(""); }}
              className={`py-3 rounded-xl border-2 flex items-center justify-center gap-2 font-bold transition-colors ${
                type === "in"
                  ? "border-emerald-500 bg-emerald-50 text-emerald-700"
                  : "border-slate-100 text-slate-500 hover:bg-slate-50"
              }`}
            >
              <ArrowDownToLine size={18} className={type === "in" ? "text-emerald-500" : ""} />
              Kas Masuk
            </button>
          </div>

          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-2">
              Nominal Transaksi <span className="text-red-500">*</span>
            </label>
            <div className="relative">
              <span className="absolute inset-y-0 left-0 pl-4 flex items-center text-slate-500 font-semibold text-sm pointer-events-none">
                Rp
              </span>
              <input
                type="text"
                inputMode="numeric"
                autoFocus
                placeholder="0"
                value={formatDisplay(amount)}
                onChange={handleAmountChange}
                className={`w-full pl-12 pr-4 py-3 border-2 rounded-xl text-base font-semibold text-slate-800 outline-none focus:ring-2 transition-colors ${
                  error && !amount ? "border-red-400 bg-red-50 focus:ring-red-500/30" : "border-slate-200 focus:border-indigo-500"
                }`}
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-2">
              Keterangan / Tujuan <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              placeholder="Contoh: Beli Air Galon, Tukar Uang Kecil"
              value={reason}
              onChange={(e) => { setReason(e.target.value); setError(""); }}
              className={`w-full px-4 py-3 border-2 rounded-xl text-sm font-medium text-slate-800 outline-none focus:ring-2 transition-colors ${
                error && !reason ? "border-red-400 bg-red-50 focus:ring-red-500/30" : "border-slate-200 focus:border-indigo-500"
              }`}
            />
          </div>

          {error && (
            <p className="text-sm text-red-600 flex items-center gap-1.5">
              <X size={14} /> {error}
            </p>
          )}

          <div className="pt-2 flex gap-3">
            <button
              onClick={onClose}
              className="flex-1 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-bold transition-colors"
            >
              Batal
            </button>
            <button
              onClick={handleSubmit}
              disabled={isPending}
              className={`flex-1 py-3 disabled:opacity-60 disabled:cursor-not-allowed text-white rounded-xl font-bold shadow-lg transition-all flex items-center justify-center gap-2 ${
                type === "out" ? "bg-red-600 hover:bg-red-700 shadow-red-600/25" : "bg-emerald-600 hover:bg-emerald-700 shadow-emerald-600/25"
              }`}
            >
              {isPending ? (
                <><Loader2 size={16} className="animate-spin" /> Menyimpan...</>
              ) : (
                <>Simpan</>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
