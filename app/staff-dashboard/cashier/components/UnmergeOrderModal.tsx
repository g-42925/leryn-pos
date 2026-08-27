"use client"

import { useState } from "react"
import { X, Scissors, ShoppingBag, AlertCircle, Loader2, CheckCircle2, Table } from "lucide-react"
import { unmergeOrderAction } from "@/app/actions/staff-orders"
import { useRouter } from "next/navigation"

interface UnmergeOrderModalProps {
  mergedOrder: any
  onClose: () => void
  onSuccess: (updatedOrder: any) => void
}

// Ambil grup unik berdasarkan mergedFromOrderId
function getMergedGroups(order: any): { orderId: string; tableName: string; items: any[]; total: number }[] {
  const groups: Record<string, { orderId: string; tableName: string; items: any[]; total: number }> = {}

  for (const item of (order.items || [])) {
    if (!item.mergedFromOrderId) continue // lewati item asli
    const key = item.mergedFromOrderId
    if (!groups[key]) {
      groups[key] = {
        orderId: key,
        tableName: item.mergedFromTableName || `Order #${key.slice(-6).toUpperCase()}`,
        items: [],
        total: 0,
      }
    }
    const addTotal = (item.additionals || []).reduce((a: number, x: any) => a + x.price, 0)
    const itemTotal = (item.price + addTotal) * item.quantity - (item.discountAmount || 0)
    groups[key].items.push(item)
    groups[key].total += itemTotal
  }

  return Object.values(groups)
}

export function UnmergeOrderModal({ mergedOrder, onClose, onSuccess }: UnmergeOrderModalProps) {
  const router = useRouter()
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null)
  const [isProcessing, setIsProcessing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const fmt = (n: number) =>
    new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(n)

  const mergedGroups = getMergedGroups(mergedOrder)

  const handleUnmerge = async () => {
    if (!selectedGroupId) return
    setIsProcessing(true)
    setError(null)
    const res = await unmergeOrderAction(mergedOrder._id, selectedGroupId)
    setIsProcessing(false)

    if (res.success) {
      router.refresh()
      onSuccess(res.data)
      onClose()
    } else {
      setError(res.message || "Terjadi kesalahan saat memisahkan tagihan.")
    }
  }

  const selectedGroup = mergedGroups.find((g) => g.orderId === selectedGroupId)

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-gray-900/50 backdrop-blur-sm">
      <div className="bg-white rounded-3xl w-full max-w-lg shadow-2xl flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-gray-100">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-rose-50 rounded-full flex items-center justify-center text-rose-600">
              <Scissors size={20} />
            </div>
            <div>
              <h2 className="text-xl font-black text-gray-800">Pisahkan Tagihan</h2>
              <p className="text-sm font-medium text-gray-500">
                Dari: {mergedOrder.tableName || `Order #${mergedOrder._id.slice(-6).toUpperCase()}`}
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

          {mergedGroups.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-slate-400">
              <ShoppingBag size={40} className="mb-3 opacity-30" />
              <p className="font-medium text-center">Tidak ada tagihan gabungan</p>
              <p className="text-sm text-center mt-1">
                Pesanan ini tidak memiliki tagihan yang pernah digabungkan, atau semua item sudah merupakan item asli.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-sm font-semibold text-gray-500 uppercase tracking-wider mb-4">
                Pilih Tagihan yang Akan Dipisahkan
              </p>

              {mergedGroups.map((group) => {
                const isSelected = selectedGroupId === group.orderId
                return (
                  <button
                    key={group.orderId}
                    onClick={() => setSelectedGroupId(group.orderId)}
                    className={`w-full text-left p-4 rounded-2xl border-2 transition-all flex items-start gap-4 ${
                      isSelected
                        ? "border-rose-500 bg-rose-50 shadow-md shadow-rose-100"
                        : "border-gray-100 bg-white hover:border-rose-300 hover:shadow-sm"
                    }`}
                  >
                    <div className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 mt-0.5 transition-all ${
                      isSelected ? "bg-rose-500 text-white" : "bg-gray-100 text-gray-400"
                    }`}>
                      {isSelected ? <CheckCircle2 size={20} /> : <Table size={20} />}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className={`font-bold text-base leading-tight ${isSelected ? "text-rose-800" : "text-gray-800"}`}>
                        {group.tableName}
                      </p>
                      <p className="text-sm text-gray-500 mt-0.5">{group.items.length} item</p>
                      {/* Preview item */}
                      <ul className="mt-2 space-y-0.5">
                        {group.items.slice(0, 3).map((item: any, idx: number) => (
                          <li key={idx} className="text-xs text-gray-500">
                            {item.quantity}x {item.menuName}
                            {item.notes ? <span className="italic text-amber-600"> — {item.notes}</span> : ""}
                          </li>
                        ))}
                        {group.items.length > 3 && (
                          <li className="text-xs text-gray-400">...dan {group.items.length - 3} item lainnya</li>
                        )}
                      </ul>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className={`font-black text-base ${isSelected ? "text-rose-600" : "text-gray-700"}`}>
                        {fmt(group.total)}
                      </p>
                    </div>
                  </button>
                )
              })}
            </div>
          )}
        </div>

        {/* Footer Summary & Action */}
        {selectedGroup && (
          <div className="px-6 py-3 bg-rose-50 border-t border-rose-100">
            <p className="text-xs text-rose-700 font-medium text-center">
              <span className="font-black">{selectedGroup.tableName}</span> akan menjadi pesanan aktif baru yang terpisah dari tagihan ini.
            </p>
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
            onClick={handleUnmerge}
            disabled={!selectedGroupId || isProcessing}
            className="flex-1 py-3 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-xl font-bold transition-all flex items-center justify-center gap-2 shadow-lg shadow-rose-500/20"
          >
            {isProcessing ? (
              <><Loader2 size={18} className="animate-spin" /> Memisahkan...</>
            ) : (
              <><Scissors size={18} /> Pisahkan Tagihan</>
            )}
          </button>
        </div>
      </div>
    </div>
  )
}
