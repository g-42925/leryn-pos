"use client"

import { useState, useEffect, useCallback } from "react"
import { CookingPot, RefreshCw, Loader2, AlertCircle, LogOut } from "lucide-react"
import { useRouter } from "next/navigation"
import { getKdsOrdersAction, updateOrderItemStatusAction } from "@/app/actions/kds"
import { staffLogoutAction } from "@/app/actions/staff-logout"
import { KdsBoard } from "./components/kds-board"

export default function KdsPage() {
  const router = useRouter()
  const [orders, setOrders] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Fitur auto-refresh toggle
  const [autoRefresh, setAutoRefresh] = useState(true)

  const loadData = useCallback(async (isSilent = false) => {
    if (!isSilent) setLoading(true)
    setIsRefreshing(true)
    try {
      const res = await getKdsOrdersAction()
      if (res.success) {
        setOrders(res.data || [])
        setError(null)
      } else {
        setError(res.message || "Gagal memuat data KDS")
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

  const handleUpdateItem = async (orderId: string, itemId: string, newStatus: string) => {
    const res = await updateOrderItemStatusAction(orderId, itemId, newStatus)
    if (res.success) {
      // Optimistic update locally
      setOrders(prev => prev.map(o => {
        if (o._id !== orderId) return o
        return {
          ...o,
          items: o.items.map((i: any) => i._id === itemId ? { ...i, status: newStatus } : i)
        }
      }))
    } else {
      alert("Gagal update status: " + res.message)
    }
  }

  // Hitung statistik singkat
  const allItems = orders.flatMap(o => o.items.filter((i: any) => ["pending", "preparing", "ready"].includes(i.status)))
  const totalPending = allItems.filter(i => i.status === "pending").length
  const totalPreparing = allItems.filter(i => i.status === "preparing").length
  const totalReady = allItems.filter(i => i.status === "ready").length

  return (
    <div className="min-h-screen bg-slate-100 p-6 sm:p-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
        <div>
          <div className="flex items-center gap-3 text-teal-700 mb-2">
            <CookingPot size={28} />
            <h1 className="text-3xl font-black tracking-tight">Kitchen Display</h1>
          </div>
          <p className="text-slate-500 font-medium">Pantau dan kelola antrean pesanan</p>
        </div>

        <div className="flex items-center gap-4">
          <label className="flex items-center gap-2 text-sm font-bold text-slate-600 bg-white px-4 py-2 rounded-xl shadow-sm cursor-pointer">
            <input
              type="checkbox"
              checked={autoRefresh}
              onChange={(e) => setAutoRefresh(e.target.checked)}
              className="w-4 h-4 text-teal-600 rounded"
            />
            Auto-Refresh
          </label>
          <button
            onClick={() => loadData()}
            disabled={isRefreshing}
            className="flex items-center gap-2 bg-teal-600 hover:bg-teal-700 text-white px-5 py-2.5 rounded-xl font-bold transition-all shadow-lg shadow-teal-500/30 disabled:opacity-50"
          >
            <RefreshCw size={18} className={isRefreshing ? "animate-spin" : ""} />
            {isRefreshing ? "Memuat..." : "Refresh"}
          </button>
          <button
            onClick={() => staffLogoutAction()}
            className="flex items-center gap-2 bg-white hover:bg-red-50 text-red-500 hover:text-red-700 px-4 py-2.5 rounded-xl font-bold transition-all shadow-sm border border-red-100"
            title="Keluar / Ganti Mode"
          >
            <LogOut size={16} />
            Keluar
          </button>
        </div>
      </div>

      {/* Statistik */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
        <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-200">
          <p className="text-slate-500 text-sm font-bold uppercase tracking-wider mb-1">Menunggu Dimasak</p>
          <p className="text-3xl font-black text-slate-800">{totalPending} <span className="text-base font-medium text-slate-400">porsi</span></p>
        </div>
        <div className="bg-amber-50 p-5 rounded-2xl shadow-sm border border-amber-200">
          <p className="text-amber-700 text-sm font-bold uppercase tracking-wider mb-1">Sedang Dimasak</p>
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
        <div className="flex flex-col items-center justify-center h-64 text-teal-600">
          <Loader2 size={48} className="animate-spin mb-4" />
          <p className="font-bold">Memuat antrean dapur...</p>
        </div>
      ) : (
        <KdsBoard orders={orders} onUpdateItem={handleUpdateItem} />
      )}
    </div>
  )
}
