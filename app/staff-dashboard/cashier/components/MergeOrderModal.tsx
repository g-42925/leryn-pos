"use client"

import { useState } from "react"
import { X, GitMerge, Table, ShoppingBag, AlertCircle, Loader2, CheckCircle2 } from "lucide-react"
import { mergeOrdersAction } from "@/app/actions/staff-orders"
import { useRouter } from "next/navigation"

interface MergeOrderModalProps {
  targetOrder: any
  allActiveOrders: any[]
  onClose: () => void
  onSuccess: (updatedOrder: any) => void
}

export function MergeOrderModal({ targetOrder, allActiveOrders, onClose, onSuccess }: MergeOrderModalProps) {
  const router = useRouter()
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [isProcessing, setIsProcessing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const fmt = (n: number) =>
    new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(n)

  // Pesanan yang bisa dipilih = semua active order kecuali target itu sendiri
  const candidateOrders = allActiveOrders.filter(
    (o) => o._id !== targetOrder._id
  )

  const toggleSelect = (orderId: string) => {
    setSelectedIds((prev) =>
      prev.includes(orderId) ? prev.filter((id) => id !== orderId) : [...prev, orderId]
    )
  }

  const selectedOrders = candidateOrders.filter((o) => selectedIds.includes(o._id))
  const totalSelectedAmount = selectedOrders.reduce((acc, o) => acc + (o.totalAmount || 0), 0)
  const mergedTotal = (targetOrder.totalAmount || 0) + totalSelectedAmount

  const handleMerge = async () => {
    if (selectedIds.length === 0) return
    setIsProcessing(true)
    setError(null)
    const res = await mergeOrdersAction(targetOrder._id, selectedIds)
    setIsProcessing(false)
    if (res.success) {
      router.refresh()
      onSuccess(res.data)
      onClose()
    } else {
      setError(res.message || "Terjadi kesalahan saat menggabungkan tagihan.")
    }
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-gray-900/50 backdrop-blur-sm">
      <div className="bg-white rounded-3xl w-full max-w-xl shadow-2xl flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-gray-100">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-indigo-50 rounded-full flex items-center justify-center text-indigo-600">
              <GitMerge size={20} />
            </div>
            <div>
              <h2 className="text-xl font-black text-gray-800">Gabung Tagihan</h2>
              <p className="text-sm font-medium text-gray-500">
                Target: {targetOrder.tableName || `#${targetOrder._id.slice(-6).toUpperCase()}`}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-full transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto flex-1">
          {error && (
            <div className="mb-4 bg-red-50 text-red-600 p-4 rounded-xl flex items-start gap-3 border border-red-100 text-sm font-medium">
              <AlertCircle size={18} className="shrink-0 mt-0.5" />
              {error}
            </div>
          )}

          {candidateOrders.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-slate-400">
              <ShoppingBag size={40} className="mb-3 opacity-30" />
              <p className="font-medium">Tidak ada pesanan aktif lainnya</p>
              <p className="text-sm text-center mt-1">Semua meja sudah tidak memiliki pesanan aktif yang bisa digabung.</p>
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-sm font-semibold text-gray-500 uppercase tracking-wider mb-4">
                Pilih Pesanan yang Akan Digabung ke{" "}
                <span className="text-indigo-600">{targetOrder.tableName || `Order #${targetOrder._id.slice(-6).toUpperCase()}`}</span>
              </p>

              {candidateOrders.map((order) => {
                const isSelected = selectedIds.includes(order._id)
                return (
                  <button
                    key={order._id}
                    onClick={() => toggleSelect(order._id)}
                    className={`w-full text-left p-4 rounded-2xl border-2 transition-all flex items-center gap-4 ${
                      isSelected
                        ? "border-indigo-500 bg-indigo-50 shadow-md shadow-indigo-100"
                        : "border-gray-100 bg-white hover:border-indigo-300 hover:shadow-sm"
                    }`}
                  >
                    <div className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 transition-all ${
                      isSelected ? "bg-indigo-500 text-white" : "bg-gray-100 text-gray-400"
                    }`}>
                      {isSelected ? <CheckCircle2 size={20} /> : <Table size={20} />}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className={`font-bold text-base leading-tight ${isSelected ? "text-indigo-800" : "text-gray-800"}`}>
                        {order.tableName || `Order #${order._id.slice(-6).toUpperCase()}`}
                      </p>
                      <p className="text-sm text-gray-500 mt-0.5">
                        {order.items?.length || 0} item • {order.pax} pax
                        {order.status === "partially_paid" && (
                          <span className="ml-2 text-amber-600 font-semibold">• Sebagian Dibayar</span>
                        )}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className={`font-black text-base ${isSelected ? "text-indigo-600" : "text-gray-700"}`}>
                        {fmt(order.totalAmount || 0)}
                      </p>
                      <p className="text-xs text-gray-400 mt-0.5">#{order._id.slice(-6).toUpperCase()}</p>
                    </div>
                  </button>
                )
              })}
            </div>
          )}
        </div>

        {/* Footer Summary & Action */}
        {selectedIds.length > 0 && (
          <div className="px-6 py-4 bg-indigo-50 border-t border-indigo-100 rounded-b-3xl">
            <div className="flex items-center justify-between mb-3 text-sm font-medium text-indigo-700">
              <span>Tagihan {targetOrder.tableName || "Target"}</span>
              <span>{fmt(targetOrder.totalAmount || 0)}</span>
            </div>
            {selectedOrders.map((o) => (
              <div key={o._id} className="flex items-center justify-between mb-1 text-sm font-medium text-indigo-700">
                <span>+ {o.tableName || `Order #${o._id.slice(-6).toUpperCase()}`}</span>
                <span>{fmt(o.totalAmount || 0)}</span>
              </div>
            ))}
            <div className="flex items-center justify-between pt-3 border-t border-indigo-200 font-black text-indigo-900 text-base mt-2">
              <span>Total Gabungan</span>
              <span>{fmt(mergedTotal)}</span>
            </div>
          </div>
        )}

        <div className="p-6 border-t border-gray-100 flex gap-3">
          <button
            onClick={onClose}
            disabled={isProcessing}
            className="px-6 py-3 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl font-bold transition-all"
          >
            Batal
          </button>
          <button
            onClick={handleMerge}
            disabled={selectedIds.length === 0 || isProcessing}
            className="flex-1 py-3 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-xl font-bold transition-all flex items-center justify-center gap-2 shadow-lg shadow-indigo-500/20"
          >
            {isProcessing ? (
              <><Loader2 size={18} className="animate-spin" /> Menggabungkan...</>
            ) : (
              <><GitMerge size={18} /> Gabungkan {selectedIds.length > 0 ? `(${selectedIds.length} Pesanan)` : ""}</>
            )}
          </button>
        </div>
      </div>
    </div>
  )
}
