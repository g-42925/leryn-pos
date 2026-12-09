"use client"

import { Clock, MapPin, Hash, ReceiptText, Loader2, Send, CheckCircle2, Wifi } from "lucide-react"
import { useState } from "react"
import { activateOfflineOrder, pushOfflineOrderToRelay } from "@/lib/offline-sync"
import { useRouter } from "next/navigation"

export function OfflineOrderCard({ order, onActivated, onRefresh }: {
  order: any
  onActivated?: () => void
  onRefresh?: () => void
}) {
  const router = useRouter()
  const [isActivating, setIsActivating] = useState(false)
  const [isPushing, setIsPushing] = useState(false)
  const [pushedSuccess, setPushedSuccess] = useState(!!order.pushedViaRelay)

  const formatRupiah = (n: number) =>
    new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(n)

  const formatTime = (dateStr: string) =>
    new Date(dateStr).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })

  const handleActivate = async () => {
    if (!confirm("Aktifkan pesanan ini? Pesanan akan aktif secara lokal dan bisa dilempar ke kasir/dapur.")) return
    setIsActivating(true)
    const res = await activateOfflineOrder(order.clientOrderId)
    setIsActivating(false)
    if (res.success) {
      onActivated?.()
      onRefresh?.()
      router.refresh()
    } else {
      alert("Gagal: " + res.message)
    }
  }

  const handlePushToRelay = async () => {
    setIsPushing(true)
    const res = await pushOfflineOrderToRelay(order.clientOrderId)
    setIsPushing(false)
    if (res.success) {
      setPushedSuccess(true)
      onRefresh?.()
      alert(res.message || "Pesanan berhasil dilempar ke Kasir & Dapur!")
    } else {
      alert("Gagal melempar pesanan: " + res.message)
    }
  }

  const statusColor = order.status === "active" ? "bg-blue-500" : "bg-amber-500"
  const statusLabel = order.status === "active" ? "Aktif (Offline)" : "Draft (Offline)"

  return (
    <div className="bg-white rounded-3xl p-5 shadow-sm ring-2 ring-amber-200 flex flex-col gap-4 group relative">
      {/* Offline badge */}
      <div className="absolute top-3 right-3 flex items-center gap-1 bg-amber-100 text-amber-700 text-[10px] font-bold px-2 py-0.5 rounded-full border border-amber-200">
        <Wifi size={10} className="stroke-[2.5]" />
        OFFLINE
      </div>

      <div className="flex justify-between items-start border-b border-gray-100 pb-4 pr-20">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <span className={`w-2.5 h-2.5 rounded-full ${statusColor}`} />
            <span className="font-bold text-gray-900 text-lg">
              {order.orderType === "dine-in" ? "Dine In" : "Take Away"}
            </span>
            <span className="text-xs bg-gray-100 text-gray-500 font-semibold px-2 py-0.5 rounded-full">
              {statusLabel}
            </span>
          </div>
          <div className="text-gray-500 text-sm font-medium flex items-center gap-1.5">
            <Hash size={14} /> {order.clientOrderId.slice(-8).toUpperCase()}
            <span className="text-gray-300">•</span>
            <Clock size={14} /> {formatTime(order.createdAt)}
          </div>
        </div>

        {order.orderType === "dine-in" && order.tableName && (
          <div className="bg-teal-50 px-3 py-1.5 rounded-xl border border-teal-100 flex items-center gap-1.5 shrink-0 text-teal-800">
            <MapPin size={14} />
            <span className="font-extrabold text-sm">{order.tableName}</span>
          </div>
        )}
      </div>

      <div className="flex-1">
        <div className="flex items-center gap-2 text-sm font-semibold text-gray-400 mb-2">
          <ReceiptText size={16} />
          <span className="uppercase tracking-wider text-xs">Pesanan</span>
        </div>
        <ul className="space-y-2">
          {order.items.slice(0, 3).map((item: any, idx: number) => (
            <li key={idx} className="flex justify-between items-start text-sm">
              <div className="flex gap-2">
                <span className="font-bold text-teal-600 bg-teal-50 px-1.5 rounded-md h-fit">{item.quantity}x</span>
                <span className="font-medium text-gray-700">{item.menuName || item.name}</span>
              </div>
              <span className="text-gray-500 shrink-0">{formatRupiah(item.price * item.quantity)}</span>
            </li>
          ))}
          {order.items.length > 3 && (
            <li className="text-xs text-gray-400 italic">+{order.items.length - 3} item lainnya</li>
          )}
        </ul>
      </div>

      <div className="pt-4 border-t border-gray-100 flex justify-between items-center mt-auto">
        <span className="text-sm font-bold text-gray-400">Total</span>
        <span className="text-xl font-black text-teal-600">{formatRupiah(order.totalAmount)}</span>
      </div>

      {/* Action: Draft offline → Aktifkan */}
      {order.status === "draft" && (
        <div className="pt-2 border-t border-gray-100 flex flex-col gap-2">
          <button
            disabled={isActivating}
            onClick={handleActivate}
            className="w-full py-2.5 bg-teal-500 hover:bg-teal-600 disabled:bg-teal-300 text-white rounded-xl font-bold transition-colors shadow-sm flex items-center justify-center gap-2 text-sm cursor-pointer"
          >
            {isActivating ? (
              <><Loader2 size={16} className="animate-spin" /> Memproses...</>
            ) : (
              "Aktifkan Pesanan (Offline)"
            )}
          </button>
        </div>
      )}

      {/* Active offline → Tombol Lempar ke Kasir & Kitchen */}
      {order.status === "active" && (
        <div className="pt-2 border-t border-gray-100 flex flex-col gap-2">
          {pushedSuccess ? (
            <div className="flex items-center justify-center gap-1.5 py-2 px-3 bg-emerald-50 text-emerald-700 rounded-xl text-xs font-semibold border border-emerald-200">
              <CheckCircle2 size={14} />
              <span>Sudah dilempar ke Kasir & Kitchen</span>
            </div>
          ) : (
            <button
              disabled={isPushing}
              onClick={handlePushToRelay}
              className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-300 text-white rounded-xl font-bold transition-colors shadow-sm flex items-center justify-center gap-2 text-sm cursor-pointer"
            >
              {isPushing ? (
                <><Loader2 size={16} className="animate-spin" /> Mengirim...</>
              ) : (
                <>
                  <Send size={15} />
                  <span>Lempar ke Kasir & Kitchen</span>
                </>
              )}
            </button>
          )}
        </div>
      )}
    </div>
  )
}
