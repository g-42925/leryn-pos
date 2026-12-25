"use client"

import { useState, useEffect, useCallback, useRef } from "react"
import { GlassWater, Loader2, AlertCircle } from "lucide-react"
import { getBarOrdersAction, updateOrderItemStatusAction } from "@/app/actions/kds"
import { KdsBoard } from "../kds/components/kds-board"

export default function BarPage() {
  const [orders, setOrders] = useState<any[]>([])
  const [offlineRelayOrders, setOfflineRelayOrders] = useState<any[]>([])
  const [soundEnabled, setSoundEnabled] = useState(true)
  const audioCtxRef = useRef<AudioContext | null>(null)

  const playNewOrderChime = useCallback(() => {
    if (!soundEnabled) return
    try {
      audioCtxRef.current ??= new AudioContext()
      const ctx = audioCtxRef.current
        // Dua nada naik untuk antrean bar
        ;[880, 1174.7].forEach((freq, i) => {
          const osc = ctx.createOscillator()
          const gain = ctx.createGain()
          osc.type = "sine"
          osc.frequency.value = freq
          const start = ctx.currentTime + i * 0.18
          gain.gain.setValueAtTime(0.0001, start)
          gain.gain.exponentialRampToValueAtTime(0.25, start + 0.02)
          gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.16)
          osc.connect(gain).connect(ctx.destination)
          osc.start(start)
          osc.stop(start + 0.18)
        })
    } catch { }
  }, [soundEnabled])

  // SSE Listener untuk menerima order offline yang dilempar waitress via LAN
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
          playNewOrderChime()
        }
      } catch (err) { }
    }

    return () => {
      eventSource.close()
    }
  }, [playNewOrderChime])

  // Browser memblokir audio sebelum ada interaksi pengguna: aktifkan sekali
  useEffect(() => {
    const unlock = () => {
      audioCtxRef.current?.resume().catch(() => { })
    }
    window.addEventListener("pointerdown", unlock, { once: true })
    window.addEventListener("keydown", unlock, { once: true })
    return () => {
      window.removeEventListener("pointerdown", unlock)
      window.removeEventListener("keydown", unlock)
    }
  }, [])

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [autoRefresh] = useState(true)

  // ── Notifikasi order baru ────────────────────────────────────────────────
  const knownOrderIdsRef = useRef<Set<string> | null>(null)

  const detectNewOrders = useCallback((incoming: any[]) => {
    const ids = incoming.map((o) => String(o._id))
    if (knownOrderIdsRef.current === null) {
      knownOrderIdsRef.current = new Set(ids)
      return
    }
    const known = knownOrderIdsRef.current
    const fresh = ids.filter((id) => !known.has(id))
    ids.forEach((id) => known.add(id))
    if (fresh.length > 0) playNewOrderChime()
  }, [playNewOrderChime])

  const loadData = useCallback(async (isSilent = false) => {
    if (!isSilent) setLoading(true)
    try {
      const res = await getBarOrdersAction()
      if (res.success) {
        detectNewOrders(res.data || [])
        setOrders(res.data || [])
        setError(null)
      } else {
        setError(res.message || "Gagal memuat data bar")
      }
    } catch (err: any) {
      setError(err.message || "Terjadi kesalahan")
    } finally {
      if (!isSilent) setLoading(false)
    }
  }, [detectNewOrders])

  useEffect(() => {
    loadData()
  }, [loadData])

  // Polling Auto-Refresh
  useEffect(() => {
    if (!autoRefresh) return
    const intervalId = setInterval(() => {
      loadData(true)
    }, 5000)
    return () => clearInterval(intervalId)
  }, [autoRefresh, loadData])

  const handleUpdateItem = async (orderId: string, itemId: string, newStatus: string) => {
    const res = await updateOrderItemStatusAction(orderId, itemId, newStatus)
    if (res.success) {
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

  // Statistik
  const allItems = orders.flatMap(o => o.items.filter((i: any) => ["pending", "preparing", "ready"].includes(i.status)))
  const totalPending = allItems.filter(i => i.status === "pending").length
  const totalPreparing = allItems.filter(i => i.status === "preparing").length
  const totalReady = allItems.filter(i => i.status === "ready").length

  const combinedOrders = [
    ...orders,
    ...offlineRelayOrders.filter(
      (off) => !orders.some((on) => on.clientOrderId === off.clientOrderId || on._id === off.clientOrderId)
    ),
  ]

  return (
    <div className="min-h-screen bg-slate-100 p-3 sm:p-6 md:p-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 sm:gap-4 mb-4 sm:mb-6">
        <div>
          <div className="flex items-center gap-2 sm:gap-3 text-teal-700 mb-1 sm:mb-2">
            <GlassWater size={24} className="shrink-0 sm:w-7 sm:h-7" />
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight">Bar Display</h1>
          </div>
          <p className="text-sm sm:text-base text-slate-500 font-medium">Pantau dan kelola antrean pesanan minuman</p>
        </div>
      </div>

      {/* Statistik */}
      <div className="grid grid-cols-3 gap-2 sm:gap-4 mb-4 sm:mb-8">
        <div className="bg-white p-3 sm:p-5 rounded-2xl shadow-sm border border-slate-200">
          <p className="text-slate-500 text-[10px] sm:text-sm font-bold uppercase tracking-wider mb-1 leading-tight">Menunggu Diproses</p>
          <p className="text-xl sm:text-3xl font-black text-slate-800">{totalPending} <span className="text-xs sm:text-base font-medium text-slate-400">porsi</span></p>
        </div>
        <div className="bg-amber-50 p-3 sm:p-5 rounded-2xl shadow-sm border border-amber-200">
          <p className="text-amber-700 text-[10px] sm:text-sm font-bold uppercase tracking-wider mb-1 leading-tight">Sedang Diproses</p>
          <p className="text-xl sm:text-3xl font-black text-amber-600">{totalPreparing} <span className="text-xs sm:text-base font-medium text-amber-400">porsi</span></p>
        </div>
        <div className="bg-teal-50 p-3 sm:p-5 rounded-2xl shadow-sm border border-teal-200">
          <p className="text-teal-700 text-[10px] sm:text-sm font-bold uppercase tracking-wider mb-1 leading-tight">Siap Disajikan</p>
          <p className="text-xl sm:text-3xl font-black text-teal-600">{totalReady} <span className="text-xs sm:text-base font-medium text-teal-400">porsi</span></p>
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
          <p className="font-bold">Memuat antrean bar...</p>
        </div>
      ) : (
        <KdsBoard orders={combinedOrders} onUpdateItem={handleUpdateItem} station="bar" />
      )}
    </div>
  )
}
