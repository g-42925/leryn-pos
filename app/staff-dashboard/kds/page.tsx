"use client"

import { useState, useEffect, useCallback, useRef } from "react"
import { CookingPot, RefreshCw, Loader2, AlertCircle, LogOut, Users, ChevronDown } from "lucide-react"
import { getKdsOrdersAction, getOpenShiftsAction, updateOrderItemStatusAction } from "@/app/actions/kds"
import { staffLogoutAction } from "@/app/actions/staff-logout"
import { KdsBoard } from "./components/kds-board"

interface ShiftOption {
  _id: string
  staffName: string
  openedAt: string
  orderCounter: number
}

export default function KdsPage() {
  const [orders, setOrders] = useState<any[]>([])
  const [offlineRelayOrders, setOfflineRelayOrders] = useState<any[]>([])
  const [soundEnabled, setSoundEnabled] = useState(true)
  const audioCtxRef = useRef<AudioContext | null>(null)

  const playNewOrderChime = useCallback(() => {
    if (!soundEnabled) return
    try {
      audioCtxRef.current ??= new AudioContext()
      const ctx = audioCtxRef.current
        // Dua nada naik: "ding-ding" khas antrean dapur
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
          const kitchenItems = (ord.items || []).filter((it: any) => it.kitchenStation !== "bar")
          if (kitchenItems.length === 0) return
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
                items: kitchenItems.map((it: any, idx: number) => ({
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
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [autoRefresh, setAutoRefresh] = useState(true)

  // ── Notifikasi order baru ────────────────────────────────────────────────
  const knownOrderIdsRef = useRef<Set<string> | null>(null)

  const detectNewOrders = useCallback((incoming: any[]) => {
    const ids = incoming.map((o) => String(o._id))
    if (knownOrderIdsRef.current === null) {
      // Populasi awal: jangan bunyikan untuk order yang sudah ada
      knownOrderIdsRef.current = new Set(ids)
      return
    }
    const known = knownOrderIdsRef.current
    const fresh = ids.filter((id) => !known.has(id))
    ids.forEach((id) => known.add(id))
    // Bunyi hanya jika order baru benar-benar punya item yang belum dimasak
    if (fresh.length > 0) {
      const hasPending = incoming.some(
        (o) => fresh.includes(String(o._id)) && (o.items || []).some((i: any) => i.status === "pending")
      )
      if (hasPending) playNewOrderChime()
    }
  }, [playNewOrderChime])

  // Shift selector state
  const [openShifts, setOpenShifts] = useState<ShiftOption[]>([])
  const [selectedShiftId, setSelectedShiftId] = useState<string>("") // "" = semua shift
  const [shiftsLoading, setShiftsLoading] = useState(true)

  // Load open shifts list (refresh every 30s)
  const loadShifts = useCallback(async () => {
    setShiftsLoading(true)
    const res = await getOpenShiftsAction()
    if (res.success) {
      const shifts = res.data || []
      setOpenShifts(shifts)
      // Jika hanya ada 1 shift dan belum ada pilihan, auto-pilih
      if (shifts.length === 1) {
        setSelectedShiftId((prev: string) => prev || shifts[0]._id)
      }
    }
    setShiftsLoading(false)
  }, [])

  useEffect(() => {
    loadShifts()
    const id = setInterval(loadShifts, 30000)
    return () => clearInterval(id)
  }, [loadShifts])

  const loadData = useCallback(async (isSilent = false) => {
    if (!isSilent) setLoading(true)
    setIsRefreshing(true)
    try {
      const res = await getKdsOrdersAction(selectedShiftId || undefined)
      if (res.success) {
        detectNewOrders(res.data || [])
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
  }, [selectedShiftId, detectNewOrders])

  // Saat ganti shift, anggap semua order yang tampil sudah "dikenal"
  useEffect(() => {
    knownOrderIdsRef.current = null
  }, [selectedShiftId])

  // Reload orders whenever selected shift changes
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

  const selectedShift = openShifts.find(s => s._id === selectedShiftId)
  const formatTime = (dt: string) =>
    new Date(dt).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })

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
            <CookingPot size={24} className="shrink-0 sm:w-7 sm:h-7" />
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight">Kitchen Display</h1>
          </div>
          <p className="text-sm sm:text-base text-slate-500 font-medium">Pantau dan kelola antrean pesanan</p>
        </div>

        {
          /*
        <div className="flex flex-wrap items-center gap-2 sm:gap-4">
          <label className="flex items-center gap-1.5 text-xs sm:text-sm font-bold text-slate-600 bg-white px-2.5 sm:px-4 py-2 rounded-xl shadow-sm cursor-pointer">
            <input
              type="checkbox"
              checked={autoRefresh}
              onChange={(e) => setAutoRefresh(e.target.checked)}
              className="w-4 h-4 text-teal-600 rounded"
            />
            Auto-Refresh
          </label>
          <label className="flex items-center gap-1.5 text-xs sm:text-sm font-bold text-slate-600 bg-white px-2.5 sm:px-4 py-2 rounded-xl shadow-sm cursor-pointer">
            <input
              type="checkbox"
              checked={soundEnabled}
              onChange={(e) => setSoundEnabled(e.target.checked)}
              className="w-4 h-4 text-teal-600 rounded"
            />
            Suara
          </label>
          <button
            onClick={() => loadData()}
            disabled={isRefreshing}
            className="flex items-center gap-1.5 sm:gap-2 bg-teal-600 hover:bg-teal-700 text-white px-3 sm:px-5 py-2 sm:py-2.5 rounded-xl text-sm sm:text-base font-bold transition-all shadow-lg shadow-teal-500/30 disabled:opacity-50"
          >
            <RefreshCw size={18} className={isRefreshing ? "animate-spin" : ""} />
            {isRefreshing ? "Memuat..." : "Refresh"}
          </button>
          <button
            onClick={() => staffLogoutAction()}
            className="flex items-center gap-1.5 sm:gap-2 bg-white hover:bg-red-50 text-red-500 hover:text-red-700 px-3 sm:px-4 py-2 sm:py-2.5 rounded-xl text-sm sm:text-base font-bold transition-all shadow-sm border border-red-100"
            title="Keluar / Ganti Mode"
          >
            <LogOut size={16} />
            Keluar
          </button>
        </div>
          */
        }

      </div>

      {/* Shift Selector */}
      {
        /*
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-3 sm:p-4 mb-4 sm:mb-6">
        <div className="flex items-center gap-3 mb-3">
          <Users size={18} className="text-teal-600" />
          <span className="font-bold text-slate-700 text-sm">Filter Shift Kasir</span>
          {shiftsLoading && <Loader2 size={14} className="animate-spin text-slate-400" />}
        </div>

        {openShifts.length === 0 && !shiftsLoading ? (
          <p className="text-sm text-slate-400 italic">Belum ada shift kasir yang aktif.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => setSelectedShiftId("")}
              className={`px-3 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-bold border transition-all ${
                selectedShiftId === ""
                  ? "bg-teal-600 text-white border-teal-600 shadow-md shadow-teal-200"
                  : "bg-slate-50 text-slate-600 border-slate-200 hover:border-teal-400 hover:text-teal-600"
              }`}
            >
              Semua Shift
              <span className={`ml-1.5 text-xs px-1.5 py-0.5 rounded-md ${selectedShiftId === "" ? "bg-white/30" : "bg-slate-200"}`}>
                {orders.length} pesanan
              </span>
            </button>

            {openShifts.map((shift) => (
              <button
                key={shift._id}
                onClick={() => setSelectedShiftId(shift._id)}
                className={`px-3 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-bold border transition-all flex items-center gap-1.5 sm:gap-2 max-w-full ${
                  selectedShiftId === shift._id
                    ? "bg-teal-600 text-white border-teal-600 shadow-md shadow-teal-200"
                    : "bg-slate-50 text-slate-600 border-slate-200 hover:border-teal-400 hover:text-teal-600"
                }`}
              >
                <span className={`w-2 h-2 rounded-full shrink-0 ${selectedShiftId === shift._id ? "bg-white" : "bg-emerald-400"}`} />
                {shift.staffName}
                <span className={`text-xs px-1.5 py-0.5 rounded-md font-mono ${selectedShiftId === shift._id ? "bg-white/30" : "bg-slate-200"}`}>
                  sejak {formatTime(shift.openedAt)}
                </span>
                <span className={`text-xs px-1.5 py-0.5 rounded-md ${selectedShiftId === shift._id ? "bg-white/30 text-white" : "bg-teal-50 text-teal-700"}`}>
                  #{shift.orderCounter} order
                </span>
              </button>
            ))}
          </div>
        )}

        {selectedShift && (
          <p className="mt-3 text-xs text-slate-500 flex items-center gap-1.5">
            <ChevronDown size={12} />
            Menampilkan pesanan dari shift kasir <strong>{selectedShift.staffName}</strong> yang dibuka sejak pukul {formatTime(selectedShift.openedAt)}.
          </p>
        )}
        {!selectedShiftId && openShifts.length > 0 && (
          <p className="mt-3 text-xs text-slate-500 flex items-center gap-1.5">
            <ChevronDown size={12} />
            Menampilkan pesanan dari <strong>semua shift</strong> yang sedang aktif.
          </p>
        )}
      </div>
        */
      }


      {/* Statistik */}
      <div className="grid grid-cols-3 gap-2 sm:gap-4 mb-4 sm:mb-8">
        <div className="bg-white p-3 sm:p-5 rounded-2xl shadow-sm border border-slate-200">
          <p className="text-slate-500 text-[10px] sm:text-sm font-bold uppercase tracking-wider mb-1 leading-tight">Menunggu Dimasak</p>
          <p className="text-xl sm:text-3xl font-black text-slate-800">{totalPending} <span className="text-xs sm:text-base font-medium text-slate-400">porsi</span></p>
        </div>
        <div className="bg-amber-50 p-3 sm:p-5 rounded-2xl shadow-sm border border-amber-200">
          <p className="text-amber-700 text-[10px] sm:text-sm font-bold uppercase tracking-wider mb-1 leading-tight">Sedang Dimasak</p>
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
          <p className="font-bold">Memuat antrean dapur...</p>
        </div>
      ) : (
        <KdsBoard orders={combinedOrders} onUpdateItem={handleUpdateItem} />
      )}
    </div>
  )
}
