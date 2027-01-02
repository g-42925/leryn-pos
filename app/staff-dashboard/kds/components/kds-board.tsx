"use client"

import { useState } from "react"
import { Clock, CheckCircle, ChefHat, GlassWater, Play, Check, Printer } from "lucide-react"
import { additionalQuantityLabel } from "@/lib/quantity-format"

// Status transitions
const nextStatus = (status: string) => {
  if (status === "pending") return "preparing"
  if (status === "preparing") return "ready"
  return status
}

export function KdsBoard({
  orders,
  onUpdateItem,
  onServeItem,
  readOnly = false,
  station = "kitchen",
}: {
  orders: any[],
  onUpdateItem: (orderId: string, itemId: string, newStatus: string) => void,
  onServeItem?: (orderId: string, itemId: string) => Promise<{ success: boolean; message?: string }>,
  readOnly?: boolean,
  station?: "kitchen" | "bar",
}) {
  const [loadingItems, setLoadingItems] = useState<Record<string, boolean>>({})
  const [servingErrors, setServingErrors] = useState<Record<string, string>>({})
  const isBar = station === "bar"
  const StationIcon = isBar ? GlassWater : ChefHat

  const handleUpdate = async (orderId: string, itemId: string, currentStatus: string) => {
    const targetStatus = nextStatus(currentStatus)
    if (targetStatus === currentStatus) return

    setLoadingItems(prev => ({ ...prev, [itemId]: true }))
    await onUpdateItem(orderId, itemId, targetStatus)
    setLoadingItems(prev => ({ ...prev, [itemId]: false }))
  }

  const handleServe = async (orderId: string, itemId: string) => {
    if (!onServeItem) return
    setLoadingItems(prev => ({ ...prev, [itemId]: true }))
    setServingErrors(prev => ({ ...prev, [itemId]: "" }))
    try {
      const result = await onServeItem(orderId, itemId)
      if (!result.success) {
        setServingErrors(prev => ({ ...prev, [itemId]: result.message || "Gagal mengambil pesanan." }))
      }
    } catch {
      setServingErrors(prev => ({ ...prev, [itemId]: "Terjadi kesalahan. Coba lagi." }))
    } finally {
      setLoadingItems(prev => ({ ...prev, [itemId]: false }))
    }
  }

  if (orders.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-[60vh] text-slate-400">
        <StationIcon size={48} className="mb-4 opacity-20" />
        <p className="text-lg font-medium">Antrean {isBar ? "bar" : "dapur"} kosong.</p>
        <p className="text-sm">Belum ada pesanan aktif.</p>
      </div>
    )
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 sm:gap-6 items-start">
      {orders.map((order) => {
        // Hanya tampilkan item yang masih pending, preparing, atau ready
        const kdsItems = order.items.filter((i: any) => ["pending", "preparing", "ready"].includes(i.status))
        if (kdsItems.length === 0) return null

        // Cek waktu tunggu (elapsed time)
        const createdAt = new Date(order.createdAt)
        const now = new Date()
        const elapsedMinutes = Math.floor((now.getTime() - createdAt.getTime()) / 60000)

        // Peringatan jika > 15 menit
        const isLate = elapsedMinutes >= 15
        const isWarning = elapsedMinutes >= 10 && !isLate

        return (
          <div key={order._id} className="bg-white rounded-3xl shadow-xl shadow-slate-200/50 border border-slate-100 overflow-hidden flex flex-col">
            {/* Ticket Header */}
            <div className={`p-3 sm:p-4 border-b flex justify-between items-center gap-2 text-white ${isLate ? "bg-red-500" : isWarning ? "bg-amber-500" : "bg-teal-700"}`}>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-black text-lg sm:text-xl">#{order.orderNumber ? order.orderNumber : order._id.slice(-6).toUpperCase()}</h3>
                  {!readOnly && !isBar && (
                    <button
                      onClick={() => window.open(`/staff-dashboard/print/kitchen/${order._id}`, '_blank', 'width=400,height=600')}
                      title="Cetak Tiket Dapur"
                      className="p-1.5 bg-white/20 hover:bg-white/30 rounded-lg transition-colors"
                    >
                      <Printer size={16} />
                    </button>
                  )}
                </div>
                <p className="text-sm opacity-90 font-medium">Meja {order.tableName || "Takeaway"}</p>
              </div>
              <div className="text-right">
                <div className="flex items-center gap-1 sm:gap-1.5 justify-end bg-white/20 px-2 sm:px-3 py-1 rounded-full font-bold text-sm sm:text-base whitespace-nowrap">
                  <Clock size={14} />
                  <span>{elapsedMinutes} mnt</span>
                </div>
                <p className="text-xs opacity-80 mt-1">
                  {createdAt.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })}
                </p>
              </div>
            </div>

            {/* Catatan Pesanan */}
            {order.notes && (
              <div className="bg-yellow-50 px-3 sm:px-4 py-2.5 sm:py-3 border-b border-yellow-100 text-sm font-medium text-yellow-800 flex gap-2">
                <span className="shrink-0">📝</span>
                <p>{order.notes}</p>
              </div>
            )}

            {/* Ticket Items */}
            <div className="p-2 space-y-2 max-h-[60vh] sm:max-h-[500px] overflow-y-auto">
              {kdsItems.map((item: any) => {
                const isPending = item.status === "pending"
                const isPreparing = item.status === "preparing"
                const isReady = item.status === "ready"
                const isLoading = loadingItems[item._id]
                const canServe = readOnly && Boolean(onServeItem) && isReady && !order.isOffline
                const servedQuantity = item.servedQuantity ?? 0
                const remainingQuantity = Math.max(0, item.quantity - servedQuantity)

                return (
                  <div key={item._id} className={`flex items-stretch gap-2 sm:gap-3 p-2.5 sm:p-3 rounded-2xl border transition-all ${isReady && !canServe ? "bg-slate-50 border-slate-100 opacity-60" : "bg-white border-slate-200 hover:border-teal-300 shadow-sm"}`}>

                    {/* Item Info */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start gap-2">
                        <span className="font-black text-teal-600 bg-teal-50 px-2 py-0.5 rounded-lg text-sm" title={canServe ? `${item.quantity} porsi dipesan` : undefined}>
                          {canServe ? remainingQuantity : item.quantity}x
                        </span>
                        <h4 className={`font-bold leading-tight pt-0.5 ${isReady && !canServe ? 'line-through text-slate-400' : 'text-slate-700'}`}>
                          {item.menuName}
                        </h4>
                      </div>
                      {isReady && canServe && (
                        <p className="ml-9 sm:ml-10 mt-1 text-xs font-bold text-teal-700">
                          Tersisa {remainingQuantity} porsi siap diambil
                        </p>
                      )}

                      {/* Varian / Additionals */}
                      {item.additionals?.length > 0 && (
                        <div className="ml-9 sm:ml-10 mt-1 text-xs text-slate-500 font-medium">
                          + {item.additionals.map((a: any) => [a.name, additionalQuantityLabel(a)].filter(Boolean).join(" ")).join(", ")}
                        </div>
                      )}

                      {/* Catatan per item */}
                      {item.notes && (
                        <div className="ml-9 sm:ml-10 mt-1 text-xs text-rose-500 font-medium italic">
                          {`"${item.notes}"`}
                        </div>
                      )}
                      {servingErrors[item._id] && (
                        <p className="ml-9 sm:ml-10 mt-1 text-xs font-semibold text-red-600" role="alert">
                          {servingErrors[item._id]}
                        </p>
                      )}
                    </div>

                    {/* Action Button or Badge */}
                    {!readOnly ? (
                      <button
                        onClick={() => handleUpdate(order._id, item._id, item.status)}
                        disabled={isReady || isLoading}
                        className={`shrink-0 w-20 sm:w-24 min-h-[52px] rounded-xl font-bold text-xs flex flex-col items-center justify-center gap-1 transition-all py-2 active:scale-95 ${isReady ? "bg-slate-100 text-slate-400" :
                            isPreparing ? "bg-amber-100 text-amber-700 hover:bg-amber-200 border border-amber-200" :
                              "bg-teal-100 text-teal-700 hover:bg-teal-200 border border-teal-200"
                          }`}
                      >
                        {isLoading ? (
                          <Clock size={16} className="animate-spin" />
                        ) : isPending ? (
                          <>
                            <Play size={16} />
                            <span>{isBar ? "Proses" : "Masak"}</span>
                          </>
                        ) : isPreparing ? (
                          <>
                            <CheckCircle size={16} />
                            <span>Siap</span>
                          </>
                        ) : (
                          <>
                            <Check size={16} />
                            <span>Selesai</span>
                          </>
                        )}
                      </button>
                    ) : canServe ? (
                      <button
                        onClick={() => handleServe(order._id, item._id)}
                        disabled={isLoading || remainingQuantity <= 0}
                        className="shrink-0 w-20 sm:w-24 min-h-[52px] rounded-xl border border-teal-200 bg-teal-50 py-2 text-xs font-bold text-teal-700 transition-all hover:bg-teal-100 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50 flex flex-col items-center justify-center gap-1"
                      >
                        {isLoading ? <Clock size={16} className="animate-spin" /> : <Check size={16} />}
                        <span>{isLoading ? "Memproses" : "Ambil"}</span>
                      </button>
                    ) : (
                      <div className={`shrink-0 w-20 sm:w-24 min-h-[52px] rounded-xl font-bold text-xs flex flex-col items-center justify-center gap-1 py-2 border ${isReady ? "bg-slate-100 text-slate-400 border-slate-200" :
                          isPreparing ? "bg-amber-50 text-amber-600 border-amber-200" :
                            "bg-slate-50 text-slate-500 border-slate-200"
                        }`}>
                        {isPending ? (
                          <>
                            <Clock size={16} />
                            <span>Menunggu</span>
                          </>
                        ) : isPreparing ? (
                          <>
                            <StationIcon size={16} />
                            <span>{isBar ? "Diproses" : "Dimasak"}</span>
                          </>
                        ) : (
                          <>
                            <CheckCircle size={16} />
                            <span>Siap saji</span>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        )
      })}
    </div>
  )
}
