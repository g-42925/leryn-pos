"use client"

import { useState, useEffect, useCallback } from "react"
import { GlassWater, RefreshCw, Loader2, AlertCircle } from "lucide-react"
import { getBarOrdersAction, serveReadyOrderItemAction } from "@/app/actions/kds"
import { KdsBoard } from "../kds/components/kds-board"

export default function BarMonitorPage() {
  const [orders, setOrders] = useState<any[]>([])
  const [offlineRelayOrders, setOfflineRelayOrders] = useState<any[]>([])

  // SSE Listener untuk menerima order offline relay dari waitress via LAN
  useEffect(() => {
    const eventSource = new EventSource("/api/offline-relay/listen")
    eventSource.onmessage = (event) => {
      try {
        const payload = JSON.parse(event.data)
        if (payload.type === "new_order" && payload.order) {
          const ord = payload.order
          const barItems = (ord.items || []).filter((it: any) => it.kitchenStation === "bar")
          if (barItems.length === 0) return
          setOfflineRelayOrders((prev) => {
            if (prev.some((x) => x.clientOrderId === ord.clientOrderId || x._id === ord.clientOrderId)) {
              return prev
            }
            return [
              ...prev,
              {
                ...ord,
                _id: ord.clientOrderId,
                isOffline: true,
                orderNumber: ord.clientOrderId.slice(-4).toUpperCase(),
                items: barItems.map((it: any, idx: number) => ({
                  ...it,
                  _id: it._id || `item-${idx}`,
                  menuName: it.menuName || it.name,
                  status: it.status || "pending",
                })),
              },
            ]
          })
        }
      } catch (err) {}
    }
    return () => {
      eventSource.close()
    }
  }, [])
  const [loading, setLoading] = useState(true)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Fitur auto-refresh toggle (default nyala untuk monitor)
  const [autoRefresh, setAutoRefresh] = useState(true)

  const loadData = useCallback(async (isSilent = false) => {
    if (!isSilent) setLoading(true)
    setIsRefreshing(true)
    try {
      const res = await getBarOrdersAction()
      if (res.success) {
        setOrders(res.data || [])
        setError(null)
      } else {
        setError(res.message || "Gagal memuat data bar")
      }
    } catch (err: any) {
      setError(err.message || "Terjadi kesalahan")
    } finally {
      if (!isSilent) setLoading(false)
      setIsRefreshing(false)
    }
  }, [])

  // Initial load
  useEffect(() => {
    loadData()
  }, [loadData])

  // Polling Auto-Refresh
  useEffect(() => {
    if (!autoRefresh) return
    const intervalId = setInterval(() => {
      loadData(true)
    }, 5000) // 5 detik
    return () => clearInterval(intervalId)
  }, [autoRefresh, loadData])

  const combinedOrders = [
    ...orders,
    ...offlineRelayOrders.filter(
      (off) => !orders.some((on) => on.clientOrderId === off.clientOrderId || on._id === off.clientOrderId)
    ),
  ]

  // Hitung statistik singkat
  const allItems = combinedOrders.flatMap(o => o.items.filter((i: any) => ["pending", "preparing", "ready"].includes(i.status)))
  const totalPending = allItems.filter(i => i.status === "pending").reduce((sum, item) => sum + item.quantity, 0)
  const totalPreparing = allItems.filter(i => i.status === "preparing").reduce((sum, item) => sum + item.quantity, 0)
  const totalReady = allItems.filter(i => i.status === "ready").reduce((sum, item) => sum + Math.max(0, item.quantity - (item.servedQuantity ?? 0)), 0)

  const handleServeItem = async (orderId: string, itemId: string) => {
    const result = await serveReadyOrderItemAction(orderId, itemId)
    if (result.success) await loadData(true)
    return result
  }

  return (
    <div className="min-h-screen bg-slate-100 p-6 sm:p-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
        <div>
          <div className="flex items-center gap-3 text-teal-700 mb-2">
            <GlassWater size={28} />
            <h1 className="text-3xl font-black tracking-tight">Pantau Bar</h1>
          </div>
          <p className="text-slate-500 font-medium">Pantau proses pesanan minuman</p>
        </div>

        <div className="flex items-center gap-4 hidden">
          <label className="flex items-center gap-2 text-sm font-bold text-slate-600 bg-white px-4 py-2 rounded-xl shadow-sm cursor-pointer">
            <input
              type="checkbox"
              checked={autoRefresh}
              onChange={(e) => setAutoRefresh(e.target.checked)}
              className="w-4 h-4 text-blue-600 rounded"
            />
            Auto-Refresh
          </label>
          <button
            onClick={() => loadData()}
            disabled={isRefreshing}
            className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-5 py-2.5 rounded-xl font-bold transition-all shadow-lg shadow-blue-500/30 disabled:opacity-50"
          >
            <RefreshCw size={18} className={isRefreshing ? "animate-spin" : ""} />
            {isRefreshing ? "Memuat..." : "Refresh"}
          </button>
        </div>
      </div>

      {/* Statistik */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
        <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-200">
          <p className="text-slate-500 text-sm font-bold uppercase tracking-wider mb-1">Menunggu Diproses</p>
          <p className="text-3xl font-black text-slate-800">{totalPending} <span className="text-base font-medium text-slate-400">porsi</span></p>
        </div>
        <div className="bg-amber-50 p-5 rounded-2xl shadow-sm border border-amber-200">
          <p className="text-amber-700 text-sm font-bold uppercase tracking-wider mb-1">Sedang Diproses</p>
          <p className="text-3xl font-black text-amber-600">{totalPreparing} <span className="text-base font-medium text-amber-400">porsi</span></p>
        </div>
        <div className="bg-teal-50 p-5 rounded-2xl shadow-sm border border-teal-200">
          <p className="text-teal-700 text-sm font-bold uppercase tracking-wider mb-1">Siap Disajikan</p>
          <p className="text-3xl font-black text-teal-600">{totalReady} <span className="text-base font-medium text-teal-400">porsi</span></p>
        </div>
      </div>

      {/* Content */}
      {error ? (
        <div className="bg-red-50 text-red-600 p-6 rounded-2xl flex items-center gap-3 font-bold border border-red-200">
          <AlertCircle size={24} />
          {error}
        </div>
      ) : loading ? (
        <div className="flex flex-col items-center justify-center h-64 text-blue-600">
          <Loader2 size={48} className="animate-spin mb-4" />
          <p className="font-bold">Memuat antrean bar...</p>
        </div>
      ) : (
        <KdsBoard orders={combinedOrders} onUpdateItem={() => { }} onServeItem={handleServeItem} readOnly={true} station="bar" />
      )}
    </div>
  )
}
