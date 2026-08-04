"use client"

import { useState, useEffect, useCallback } from "react"
import { useRouter } from "next/navigation"
import {
  X,
  CreditCard,
  Users,
  CheckCircle2,
  Circle,
  Loader2,
  BadgeCheck,
  AlertCircle,
  SplitSquareHorizontal,
  Banknote,
} from "lucide-react"

interface SeatPayment {
  seatNo: number
  subtotal: number
  status: "unpaid" | "paid"
  paidAt: string | null
}

interface PaymentModalProps {
  order: any
  onClose: () => void
}

declare global {
  interface Window {
    snap: any
  }
}

type PaymentMode = "select" | "all" | "split"

export function PaymentModal({ order, onClose }: PaymentModalProps) {
  const router = useRouter()
  const [mode, setMode] = useState<PaymentMode>("select")
  const [selectedSeats, setSelectedSeats] = useState<number[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [snapReady, setSnapReady] = useState(false)

  const seatPayments: SeatPayment[] = order.seatPayments || []
  const unpaidSeats = seatPayments.filter((sp) => sp.status === "unpaid")
  const paidSeats = seatPayments.filter((sp) => sp.status === "paid")

  // Load Midtrans Snap.js
  useEffect(() => {
    if (window.snap) {
      setSnapReady(true)
      return
    }
    const script = document.createElement("script")
    script.src = "https://app.sandbox.midtrans.com/snap/snap.js"
    script.dataset.clientKey = process.env.NEXT_PUBLIC_MIDTRANS_CLIENT_KEY || ""
    script.onload = () => setSnapReady(true)
    script.onerror = () => setError("Gagal memuat Midtrans Snap. Periksa koneksi internet.")
    document.body.appendChild(script)
    return () => {
      // don't remove script on unmount - it might be needed
    }
  }, [])

  const toggleSeat = (seatNo: number) => {
    setSelectedSeats((prev) =>
      prev.includes(seatNo) ? prev.filter((s) => s !== seatNo) : [...prev, seatNo]
    )
  }

  const selectAllUnpaid = () => {
    setSelectedSeats(unpaidSeats.map((sp) => sp.seatNo))
  }

  const processPayment = useCallback(
    async (paymentMode: "all" | "split", seats?: number[]) => {
      if (!snapReady) {
        setError("Midtrans Snap belum siap. Mohon tunggu sebentar.")
        return
      }

      setIsLoading(true)
      setError(null)

      try {
        const res = await fetch("/api/midtrans/create-token", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            orderId: order._id,
            mode: paymentMode,
            seatNos: seats || [],
          }),
        })

        const data = await res.json()

        if (!data.success || !data.token) {
          throw new Error(data.message || "Gagal membuat token pembayaran")
        }

        setIsLoading(false)

        window.snap.pay(data.token, {
          onSuccess: () => {
            onClose()
            setTimeout(() => router.refresh(), 500)
          },
          onPending: () => {
            onClose()
            setTimeout(() => router.refresh(), 500)
          },
          onError: (err: any) => {
            setError("Pembayaran gagal: " + (err?.message || "Unknown error"))
          },
          onClose: () => {
            // User closed snap popup without completing payment
          },
        })
      } catch (err: any) {
        setIsLoading(false)
        setError(err.message || "Terjadi kesalahan")
      }
    },
    [snapReady, order._id, onClose, router]
  )

  const handlePayAll = () => processPayment("all")
  const handlePaySplit = () => {
    if (selectedSeats.length === 0) {
      setError("Pilih minimal 1 seat untuk melanjutkan.")
      return
    }
    processPayment("split", selectedSeats)
  }

  const formatRupiah = (amount: number) =>
    new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(amount)

  const totalUnpaid = unpaidSeats.reduce((acc, sp) => acc + sp.subtotal, 0)
  const selectedTotal = seatPayments
    .filter((sp) => selectedSeats.includes(sp.seatNo))
    .reduce((acc, sp) => acc + sp.subtotal, 0)

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />

      {/* Modal */}
      <div className="relative bg-white rounded-t-3xl sm:rounded-3xl w-full sm:max-w-lg shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="bg-gradient-to-br from-teal-500 to-emerald-600 p-6 text-white">
          <div className="flex items-center justify-between mb-1">
            <div className="flex items-center gap-2">
              <CreditCard size={20} />
              <h2 className="font-extrabold text-lg">Proses Pembayaran</h2>
            </div>
            <button
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center transition-colors"
            >
              <X size={16} />
            </button>
          </div>
          <p className="text-teal-100 text-sm">
            Meja <span className="font-bold text-white">{order.tableName || "Take Away"}</span>
            {" · "}
            <span className="font-mono">#{order._id.slice(-6).toUpperCase()}</span>
          </p>

          {/* Payment summary */}
          <div className="mt-4 bg-white/15 rounded-2xl p-3 flex items-center justify-between">
            <div>
              <p className="text-teal-100 text-xs font-medium uppercase tracking-wide">Total Belum Bayar</p>
              <p className="text-white font-black text-2xl">{formatRupiah(totalUnpaid)}</p>
            </div>
            <div className="text-right">
              {paidSeats.length > 0 && (
                <div className="text-teal-100 text-xs">
                  <BadgeCheck size={12} className="inline mr-1" />
                  {paidSeats.length} seat sudah dibayar
                </div>
              )}
              <div className="text-white text-sm font-semibold">
                {unpaidSeats.length} seat belum bayar
              </div>
            </div>
          </div>
        </div>

        {/* Content */}
        <div className="p-5 max-h-[60vh] overflow-y-auto">
          {error && (
            <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-xl flex items-start gap-2 text-red-700 text-sm">
              <AlertCircle size={16} className="shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Mode Selection */}
          {mode === "select" && (
            <div className="space-y-3">
              <p className="text-gray-500 text-sm font-medium mb-4">Pilih metode pembayaran:</p>

              {/* Pay All */}
              <button
                onClick={() => setMode("all")}
                disabled={unpaidSeats.length === 0}
                className="w-full group flex items-center gap-4 p-4 rounded-2xl border-2 border-transparent bg-teal-50 hover:border-teal-400 hover:bg-teal-50 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <div className="w-12 h-12 rounded-xl bg-teal-500 text-white flex items-center justify-center group-hover:scale-110 transition-transform shadow-lg shadow-teal-500/30">
                  <Banknote size={22} />
                </div>
                <div className="text-left flex-1">
                  <p className="font-bold text-gray-900">Bayar Semua (Single Payment)</p>
                  <p className="text-gray-500 text-sm">Lunasi seluruh tagihan meja sekaligus</p>
                </div>
                <div className="text-right">
                  <p className="font-black text-teal-600 text-lg">{formatRupiah(totalUnpaid)}</p>
                  <p className="text-xs text-gray-400">{unpaidSeats.length} seat</p>
                </div>
              </button>

              {/* Split Bill */}
              <button
                onClick={() => setMode("split")}
                disabled={unpaidSeats.length === 0}
                className="w-full group flex items-center gap-4 p-4 rounded-2xl border-2 border-transparent bg-purple-50 hover:border-purple-400 hover:bg-purple-50 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <div className="w-12 h-12 rounded-xl bg-purple-500 text-white flex items-center justify-center group-hover:scale-110 transition-transform shadow-lg shadow-purple-500/30">
                  <SplitSquareHorizontal size={22} />
                </div>
                <div className="text-left flex-1">
                  <p className="font-bold text-gray-900">Split Bill</p>
                  <p className="text-gray-500 text-sm">Pilih seat mana yang ingin dibayar</p>
                </div>
                <div className="text-right">
                  <p className="font-black text-purple-600 text-lg">{unpaidSeats.length}</p>
                  <p className="text-xs text-gray-400">seat tersedia</p>
                </div>
              </button>

              {unpaidSeats.length === 0 && (
                <div className="text-center py-4 text-gray-400 text-sm">
                  Semua seat telah dibayar
                </div>
              )}
            </div>
          )}

          {/* Pay All Confirmation */}
          {mode === "all" && (
            <div className="space-y-4">
              <button
                onClick={() => setMode("select")}
                className="text-sm text-gray-500 hover:text-gray-700 flex items-center gap-1 transition-colors"
              >
                ← Kembali
              </button>

              <div className="bg-teal-50 rounded-2xl p-4">
                <div className="flex items-center gap-2 mb-3 text-teal-800 font-bold">
                  <Banknote size={18} />
                  <span>Single Payment — Semua Seat</span>
                </div>
                <div className="space-y-2">
                  {unpaidSeats.map((sp) => (
                    <div key={sp.seatNo} className="flex justify-between items-center text-sm">
                      <div className="flex items-center gap-2 text-gray-700">
                        <Users size={14} className="text-teal-500" />
                        <span>Seat {sp.seatNo}</span>
                      </div>
                      <span className="font-semibold text-gray-800">{formatRupiah(sp.subtotal)}</span>
                    </div>
                  ))}
                </div>
                <div className="mt-3 pt-3 border-t border-teal-200 flex justify-between font-black text-teal-800">
                  <span>Total</span>
                  <span>{formatRupiah(totalUnpaid)}</span>
                </div>
              </div>

              <button
                onClick={handlePayAll}
                disabled={isLoading || !snapReady}
                className="w-full py-4 bg-gradient-to-r from-teal-500 to-emerald-500 hover:from-teal-600 hover:to-emerald-600 disabled:opacity-60 text-white font-black rounded-2xl shadow-lg shadow-teal-500/30 transition-all flex items-center justify-center gap-2 text-base"
              >
                {isLoading ? (
                  <>
                    <Loader2 size={18} className="animate-spin" />
                    <span>Memproses...</span>
                  </>
                ) : !snapReady ? (
                  <>
                    <Loader2 size={18} className="animate-spin" />
                    <span>Memuat Pembayaran...</span>
                  </>
                ) : (
                  <>
                    <CreditCard size={18} />
                    <span>Bayar {formatRupiah(totalUnpaid)}</span>
                  </>
                )}
              </button>
            </div>
          )}

          {/* Split Bill Mode */}
          {mode === "split" && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <button
                  onClick={() => setMode("select")}
                  className="text-sm text-gray-500 hover:text-gray-700 flex items-center gap-1 transition-colors"
                >
                  ← Kembali
                </button>
                <button
                  onClick={selectAllUnpaid}
                  className="text-sm text-purple-600 hover:text-purple-700 font-semibold transition-colors"
                >
                  Pilih Semua
                </button>
              </div>

              {/* Paid seats (read-only) */}
              {paidSeats.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-gray-400 uppercase tracking-widest">Sudah Dibayar</p>
                  {paidSeats.map((sp) => (
                    <div
                      key={sp.seatNo}
                      className="flex items-center gap-3 p-3 rounded-xl bg-emerald-50 border border-emerald-100 opacity-70"
                    >
                      <CheckCircle2 size={20} className="text-emerald-500 shrink-0" />
                      <div className="flex-1">
                        <p className="font-semibold text-emerald-800 text-sm">Seat {sp.seatNo}</p>
                        <p className="text-xs text-emerald-600">{formatRupiah(sp.subtotal)}</p>
                      </div>
                      <span className="text-xs bg-emerald-200 text-emerald-800 px-2 py-0.5 rounded-full font-medium">
                        Lunas
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {/* Unpaid seats (selectable) */}
              <div className="space-y-2">
                <p className="text-xs font-semibold text-gray-400 uppercase tracking-widest">Pilih Seat</p>
                {unpaidSeats.map((sp) => {
                  const isSelected = selectedSeats.includes(sp.seatNo)
                  return (
                    <button
                      key={sp.seatNo}
                      onClick={() => toggleSeat(sp.seatNo)}
                      className={`w-full flex items-center gap-3 p-3 rounded-xl border-2 transition-all text-left ${
                        isSelected
                          ? "border-purple-400 bg-purple-50 shadow-sm shadow-purple-100"
                          : "border-gray-100 bg-gray-50 hover:border-gray-300"
                      }`}
                    >
                      {isSelected ? (
                        <CheckCircle2 size={20} className="text-purple-500 shrink-0" />
                      ) : (
                        <Circle size={20} className="text-gray-300 shrink-0" />
                      )}
                      <div className="flex-1">
                        <p className={`font-semibold text-sm ${isSelected ? "text-purple-900" : "text-gray-700"}`}>
                          Seat {sp.seatNo}
                        </p>
                      </div>
                      <span className={`font-bold ${isSelected ? "text-purple-700" : "text-gray-600"}`}>
                        {formatRupiah(sp.subtotal)}
                      </span>
                    </button>
                  )
                })}
              </div>

              {/* Selected total */}
              {selectedSeats.length > 0 && (
                <div className="bg-purple-50 rounded-xl p-3 flex justify-between items-center">
                  <span className="text-purple-700 font-semibold text-sm">{selectedSeats.length} seat dipilih</span>
                  <span className="text-purple-900 font-black">{formatRupiah(selectedTotal)}</span>
                </div>
              )}

              <button
                onClick={handlePaySplit}
                disabled={selectedSeats.length === 0 || isLoading || !snapReady}
                className="w-full py-4 bg-gradient-to-r from-purple-500 to-violet-500 hover:from-purple-600 hover:to-violet-600 disabled:opacity-50 disabled:cursor-not-allowed text-white font-black rounded-2xl shadow-lg shadow-purple-500/30 transition-all flex items-center justify-center gap-2 text-base"
              >
                {isLoading ? (
                  <>
                    <Loader2 size={18} className="animate-spin" />
                    <span>Memproses...</span>
                  </>
                ) : !snapReady ? (
                  <>
                    <Loader2 size={18} className="animate-spin" />
                    <span>Memuat Pembayaran...</span>
                  </>
                ) : selectedSeats.length === 0 ? (
                  <>
                    <SplitSquareHorizontal size={18} />
                    <span>Pilih Seat Terlebih Dahulu</span>
                  </>
                ) : (
                  <>
                    <CreditCard size={18} />
                    <span>Bayar {formatRupiah(selectedTotal)}</span>
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
