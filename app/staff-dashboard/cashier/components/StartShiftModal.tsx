"use client"

import { useState, useTransition } from "react"
import { openShiftAction } from "@/app/actions/manage-shift"
import { Clock, DollarSign, Loader2, X } from "lucide-react"

interface StartShiftModalProps {
  onShiftOpened: (shift: any) => void
}

export function StartShiftModal({ onShiftOpened }: StartShiftModalProps) {
  const [startingCash, setStartingCash] = useState("")
  const [error, setError] = useState("")
  const [isPending, startTransition] = useTransition()

  const handleCashChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value.replace(/\D/g, "")
    setStartingCash(raw)
    setError("")
  }

  const formatDisplay = (val: string) => {
    if (!val) return ""
    return new Intl.NumberFormat("id-ID").format(Number(val))
  }

  const handleSubmit = () => {
    const amount = Number(startingCash) || 0
    if (amount < 0) {
      setError("Modal awal tidak boleh negatif.")
      return
    }

    startTransition(async () => {
      const res = await openShiftAction(amount)
      if (res.success) {
        onShiftOpened(res.data)
      } else {
        setError(res.message || "Gagal membuka shift.")
      }
    })
  }

  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center bg-slate-900/70 backdrop-blur-sm">
      <div className="relative w-full max-w-md mx-4 bg-white rounded-2xl shadow-2xl overflow-hidden">
        {/* Header gradient */}
        <div className="px-6 pt-6 pb-4 bg-gradient-to-br from-blue-600 to-indigo-700 text-white">
          <div className="flex items-center gap-3 mb-1">
            <div className="w-10 h-10 bg-white/20 rounded-xl flex items-center justify-center">
              <Clock size={20} />
            </div>
            <h2 className="text-xl font-bold">Buka Shift Kasir</h2>
          </div>
          <p className="text-blue-100 text-sm">
            Masukkan nominal modal awal sebelum memulai transaksi hari ini.
          </p>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5">
          <div>
            <label
              htmlFor="starting-cash"
              className="block text-sm font-semibold text-slate-700 mb-2"
            >
              Nominal Modal Awal
              <span className="text-red-500 ml-1">*</span>
            </label>
            <div className="relative">
              <span className="absolute inset-y-0 left-0 pl-4 flex items-center text-slate-500 font-semibold text-sm pointer-events-none">
                Rp
              </span>
              <input
                id="starting-cash"
                type="text"
                inputMode="numeric"
                autoFocus
                placeholder="0"
                value={formatDisplay(startingCash)}
                onChange={handleCashChange}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleSubmit()
                }}
                className={`w-full pl-12 pr-4 py-3.5 border-2 rounded-xl text-base font-semibold text-slate-800 transition-colors outline-none focus:ring-2 focus:ring-blue-500/30 ${
                  error
                    ? "border-red-400 bg-red-50 focus:border-red-500"
                    : "border-slate-200 bg-slate-50 focus:border-blue-500 focus:bg-white"
                }`}
              />
            </div>
            {error && (
              <p className="mt-2 text-sm text-red-600 flex items-center gap-1.5">
                <X size={14} />
                {error}
              </p>
            )}
            <p className="mt-2 text-xs text-slate-500">
              Isi dengan jumlah uang tunai di laci kasir. Boleh diisi 0 jika tidak ada modal awal.
            </p>
          </div>

          {/* Live preview */}
          <div className="bg-blue-50 border border-blue-100 rounded-xl p-4 flex items-start gap-3">
            <DollarSign size={18} className="text-blue-500 mt-0.5 shrink-0" />
            <div className="text-sm text-blue-700">
              <p className="font-semibold">Modal Awal yang Dimasukkan:</p>
              <p className="text-2xl font-black text-blue-800 mt-1">
                {startingCash
                  ? new Intl.NumberFormat("id-ID", {
                      style: "currency",
                      currency: "IDR",
                      maximumFractionDigits: 0,
                    }).format(Number(startingCash))
                  : "Rp 0"}
              </p>
            </div>
          </div>

          <button
            id="btn-buka-shift"
            onClick={handleSubmit}
            disabled={isPending}
            className="w-full py-4 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 disabled:cursor-not-allowed text-white rounded-xl font-bold text-base shadow-lg shadow-blue-600/25 transition-all flex items-center justify-center gap-2"
          >
            {isPending ? (
              <>
                <Loader2 size={18} className="animate-spin" />
                Membuka Shift...
              </>
            ) : (
              <>
                <Clock size={18} />
                Buka Shift
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  )
}
