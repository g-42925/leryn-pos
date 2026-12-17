"use client"

import { X, Receipt, AlertTriangle, AlertCircle, Loader2 } from "lucide-react"
import { useState } from "react"
import { useRouter } from "next/navigation"
import { voidOrderAction, refundOrderAction } from "@/app/actions/staff-orders"

export function OrderDetailsModal({ order, onClose }: { order: any, onClose: () => void }) {
  const router = useRouter()
  const [isProcessing, setIsProcessing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [refundOpen, setRefundOpen] = useState(false)
  const [refundAmount, setRefundAmount] = useState("")
  const [refundReason, setRefundReason] = useState("")
  const [refundFieldError, setRefundFieldError] = useState<string | null>(null)

  const payments: any[] = Array.isArray(order.payments) ? order.payments : []
  const paidPayments = payments.filter((p: any) => ["paid", "success", "settlement", "capture"].includes(p.status))
  const paidAmount = paidPayments.reduce((acc: number, p: any) => acc + Number(p.amount || 0), 0)
  const maxRefund = Math.max(0, Math.min(Number(order.totalAmount) || 0, paidAmount || Number(order.totalAmount) || 0))
  const refundMethod = paidPayments[0]?.method || payments[0]?.method || "cash"

  const formatRupiah = (amount: number) => {
    return new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: "IDR",
      maximumFractionDigits: 0,
    }).format(amount)
  }

  const handleVoid = async () => {
    const reason = window.prompt("Alasan pembatalan (wajib):")
    if (!reason) return

    setIsProcessing(true)
    setError(null)
    const res = await voidOrderAction(order._id, reason)
    setIsProcessing(false)

    if (res.success) {
      alert("Pesanan berhasil dibatalkan.")
      router.refresh()
      onClose()
    } else {
      setError(res.message)
    }
  }

  const handleRefund = async () => {
    setRefundFieldError(null)
    const amount = Number(refundAmount)

    if (!Number.isFinite(amount) || amount <= 0) {
      setRefundFieldError("Nominal refund harus lebih dari 0.")
      return
    }
    if (amount > maxRefund) {
      setRefundFieldError(`Nominal melebihi yang dibayar (maks ${formatRupiah(maxRefund)}).`)
      return
    }
    const reason = refundReason.trim()
    if (!reason) {
      setRefundFieldError("Alasan refund wajib diisi.")
      return
    }

    setIsProcessing(true)
    setError(null)
    const res = await refundOrderAction(order._id, reason, amount)
    setIsProcessing(false)

    if (res.success) {
      router.refresh()
      onClose()
    } else {
      setError(res.message)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-gray-900/40 backdrop-blur-sm">
      <div className="bg-white rounded-t-3xl sm:rounded-3xl w-full max-w-lg shadow-2xl flex flex-col max-h-[92vh] sm:max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between p-4 sm:p-6 border-b border-gray-100">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-teal-50 rounded-full flex items-center justify-center text-teal-600">
              <Receipt size={20} />
            </div>
            <div>
              <h2 className="text-xl font-black text-gray-800">Detail Pesanan</h2>
              <p className="text-sm font-medium text-gray-500">#{order.orderNumber ? order.orderNumber : order._id.slice(-6).toUpperCase()}</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-full transition-colors">
            <X size={20} />
          </button>
        </div>

        {/* Content */}
        <div className="p-4 sm:p-6 overflow-y-auto flex-1 bg-gray-50/50">
          {error && (
            <div className="mb-4 bg-red-50 text-red-600 p-4 rounded-xl flex items-start gap-3 border border-red-100 text-sm font-medium">
              <AlertCircle size={18} className="shrink-0 mt-0.5" />
              {error}
            </div>
          )}

          {refundOpen && order.status === "completed" && (
            <div className="mb-4 rounded-2xl border border-orange-200 bg-orange-50 p-4 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-bold text-gray-800">Refund Dana</p>
                  <p className="text-xs text-gray-600 mt-0.5">
                    Dibayar {formatRupiah(maxRefund)} via {refundMethod === "cash" ? "tunai" : refundMethod}.
                    {refundMethod === "cash" ? " Uang keluar dari laci kas." : " Dikembalikan lewat Midtrans."}
                  </p>
                </div>
                <button
                  onClick={() => { setRefundOpen(false); setRefundFieldError(null) }}
                  disabled={isProcessing}
                  className="p-1.5 text-gray-400 hover:text-gray-600 rounded-full hover:bg-white"
                  aria-label="Tutup form refund"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <div className="flex-1">
                  <label htmlFor="refund-amount" className="block text-xs font-semibold text-gray-600 mb-1">Nominal (Rp)</label>
                  <input
                    id="refund-amount"
                    type="number"
                    min={1}
                    max={maxRefund}
                    step="any"
                    inputMode="decimal"
                    value={refundAmount}
                    onChange={(e) => setRefundAmount(e.target.value)}
                    placeholder={String(maxRefund)}
                    className="w-full px-3 py-2.5 rounded-xl border border-orange-200 bg-white text-sm font-semibold tabular-nums focus:ring-2 focus:ring-orange-400 outline-none"
                  />
                </div>
                <div className="flex-[2]">
                  <label htmlFor="refund-reason" className="block text-xs font-semibold text-gray-600 mb-1">Alasan</label>
                  <input
                    id="refund-reason"
                    type="text"
                    value={refundReason}
                    onChange={(e) => setRefundReason(e.target.value)}
                    placeholder="Contoh: pesanan salah, pelanggan komplain"
                    className="w-full px-3 py-2.5 rounded-xl border border-orange-200 bg-white text-sm focus:ring-2 focus:ring-orange-400 outline-none"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <button
                  onClick={() => setRefundAmount(String(maxRefund))}
                  disabled={isProcessing}
                  className="text-xs font-medium text-orange-700 hover:text-orange-800 underline underline-offset-2"
                >
                  Isi penuh ({formatRupiah(maxRefund)})
                </button>
                <span className="flex-1" />
                <button
                  onClick={handleRefund}
                  disabled={isProcessing}
                  className="px-4 py-2.5 bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-white rounded-xl text-sm font-bold transition-all flex items-center gap-2"
                >
                  {isProcessing ? <Loader2 size={16} className="animate-spin" /> : null}
                  Proses Refund
                </button>
              </div>

              {refundFieldError && (
                <p className="text-xs font-medium text-red-600 flex items-center gap-1">
                  <AlertCircle size={14} /> {refundFieldError}
                </p>
              )}
            </div>
          )}

          <div className="space-y-4">
            <div className="bg-white p-4 rounded-2xl border border-gray-100">
              <h3 className="font-bold text-gray-800 mb-3 text-sm">Daftar Item</h3>
              <ul className="space-y-3">
                {order.items.map((item: any, idx: number) => {
                  const additionalsTotal = (item.additionals || []).reduce((acc: number, add: any) => acc + add.price, 0)
                  const itemTotal = (item.price + additionalsTotal) * item.quantity
                  return (
                    <li key={idx} className="flex justify-between items-start text-sm">
                      <div className="flex gap-3 min-w-0">
                        <span className="font-bold text-teal-600 shrink-0">{item.quantity}x</span>
                        <div className="min-w-0">
                          <p className="font-medium text-gray-800 break-words">{item.menuName}</p>
                          {item.additionals?.length > 0 && (
                            <p className="text-xs text-gray-500 mt-0.5">
                              + {item.additionals.map((a: any) => a.name).join(", ")}
                            </p>
                          )}
                          {item.notes && (
                            <p className="text-xs text-amber-600 italic mt-0.5">{`"${item.notes}"`}</p>
                          )}
                        </div>
                      </div>
                      <span className="font-semibold text-gray-600">{formatRupiah(itemTotal)}</span>
                    </li>
                  )
                })}
              </ul>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-gray-100 space-y-2 text-sm font-medium">
              <div className="flex justify-between text-gray-500">
                <span>Subtotal</span>
                <span>{formatRupiah(order.subtotal)}</span>
              </div>
              {order.totalDiscountAmount > 0 && (
                <div className="flex justify-between text-emerald-500">
                  <span>Diskon</span>
                  <span>-{formatRupiah(order.totalDiscountAmount)}</span>
                </div>
              )}
              {order.serviceCharges?.filter((sc: any) => Number(sc.amount) !== 0).map((sc: any, idx: number) => (
                <div key={`sc-${idx}`} className="flex justify-between text-gray-500">
                  <span>{sc.name} ({sc.percentage}%)</span>
                  <span>{formatRupiah(sc.amount)}</span>
                </div>
              ))}
              {order.taxes?.map((tax: any, idx: number) => {
                const included = Number(tax.included) || 0
                const charged = Math.max(0, Number(tax.amount) - included)
                return (
                  <div key={idx} className="space-y-1">
                    {charged > 0 && (
                      <div className="flex justify-between text-gray-500">
                        <span>{tax.name} ({tax.percentage}%)</span>
                        <span>{formatRupiah(charged)}</span>
                      </div>
                    )}
                    {included > 0 && (
                      <div className="flex justify-between text-xs text-gray-400 italic">
                        <span>{tax.name} ({tax.percentage}%) termasuk harga menu</span>
                        <span>{formatRupiah(included)}</span>
                      </div>
                    )}
                  </div>
                )
              })}
              <div className="pt-2 border-t border-gray-100 flex justify-between text-base font-black text-gray-800">
                <span>Total</span>
                <span className="text-teal-600">{formatRupiah(order.totalAmount)}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="p-6 border-t border-gray-100 flex gap-3 flex-wrap">
          {(order.status === "active" || order.status === "partially_paid" || order.status === "draft") && (
            <button
              onClick={handleVoid}
              disabled={isProcessing}
              className="flex-1 py-3 bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 rounded-xl font-bold transition-all flex items-center justify-center gap-2"
            >
              {isProcessing ? <Loader2 size={18} className="animate-spin" /> : <AlertTriangle size={18} />}
              Batalkan (Void)
            </button>
          )}

          {order.status === "completed" && (
            <button
              onClick={() => {
                setRefundOpen((open) => !open)
                setRefundAmount(String(maxRefund))
                setRefundFieldError(null)
              }}
              disabled={isProcessing}
              aria-expanded={refundOpen}
              className="flex-1 py-3 bg-orange-50 hover:bg-orange-100 text-orange-600 border border-orange-200 rounded-xl font-bold transition-all flex items-center justify-center gap-2"
            >
              <AlertTriangle size={18} />
              {refundOpen ? "Tutup Refund" : "Refund Dana"}
            </button>
          )}

          {order.status === "voided" && (
            <div className="flex-1 py-3 bg-gray-100 text-gray-500 rounded-xl font-bold flex items-center justify-center">
              Pesanan Dibatalkan
            </div>
          )}

          {order.status === "refunded" && (
            <div className="flex-1 py-3 bg-gray-100 text-gray-500 rounded-xl font-bold flex items-center justify-center">
              Dana Dikembalikan
            </div>
          )}
          
          <button
            onClick={() => {
              window.open(`/staff-dashboard/print/kitchen/${order._id}`, '_blank', 'width=400,height=600')
            }}
            disabled={isProcessing}
            className="flex-1 py-3 bg-teal-50 hover:bg-teal-100 text-teal-700 border border-teal-200 rounded-xl font-bold transition-all flex items-center justify-center gap-2"
          >
            Cetak Tiket Dapur
          </button>

          <button
            onClick={onClose}
            disabled={isProcessing}
            className="px-6 py-3 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl font-bold transition-all"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  )
}
