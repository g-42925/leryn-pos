"use client"

import { useEffect, useState } from "react"
import { Wifi, WifiOff, RefreshCw, AlertTriangle } from "lucide-react"
import { syncOfflineDataToServer } from "@/lib/offline-sync"
import { offlineDB } from "@/lib/offline-db"

export function OfflineSyncIndicator() {
  const [isOnline, setIsOnline] = useState(true)
  const [isSyncing, setIsSyncing] = useState(false)
  const [pendingCount, setPendingCount] = useState(0)
  const [message, setMessage] = useState<string | null>(null)

  const checkPending = async () => {
    try {
      const pOrders = await offlineDB.orders.where("syncStatus").equals("pending_create").count()
      const pPayments = await offlineDB.payments.where("syncStatus").equals("pending").count()
      setPendingCount(pOrders + pPayments)
    } catch {
      // ignore
    }
  }

  const handleSync = async () => {
    if (!navigator.onLine || isSyncing) return
    setIsSyncing(true)
    setMessage("Sedang menyinkronkan data...")
    try {
      const res = await syncOfflineDataToServer()
      if (res.errors.length > 0) {
        setMessage(`Sinkron selesai dengan beberapa catatan: ${res.errors.join(", ")}`)
      } else if (res.syncedOrders > 0 || res.syncedPayments > 0) {
        setMessage(`Berhasil sinkron ${res.syncedOrders} pesanan & ${res.syncedPayments} pembayaran`)
      } else {
        setMessage("Semua data lokal telah sinkron")
      }
    } catch (err: any) {
      setMessage(`Gagal sinkron: ${err.message}`)
    } finally {
      setIsSyncing(false)
      checkPending()
      setTimeout(() => setMessage(null), 4000)
    }
  }

  useEffect(() => {
    setIsOnline(navigator.onLine)
    checkPending()

    const onOnline = () => {
      setIsOnline(true)
      handleSync()
    }
    const onOffline = () => {
      setIsOnline(false)
    }

    window.addEventListener("online", onOnline)
    window.addEventListener("offline", onOffline)

    // Register Service Worker
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch((err) => {
        console.warn("Service worker registration error:", err)
      })
    }

    const interval = setInterval(checkPending, 5000)

    return () => {
      window.removeEventListener("online", onOnline)
      window.removeEventListener("offline", onOffline)
      clearInterval(interval)
    }
  }, [])

  return (
    <div className="fixed bottom-20 md:bottom-4 right-4 z-50 flex items-center gap-2">
      {message && (
        <div className="bg-slate-900 text-white text-xs px-3 py-1.5 rounded-lg shadow-lg animate-fade-in border border-slate-700">
          {message}
        </div>
      )}

      <div
        className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold shadow-md border cursor-pointer transition-all ${
          isOnline
            ? pendingCount > 0
              ? "bg-amber-50 text-amber-700 border-amber-200"
              : "bg-emerald-50 text-emerald-700 border-emerald-200"
            : "bg-red-50 text-red-700 border-red-200 animate-pulse"
        }`}
        onClick={handleSync}
        title={isOnline ? "Klik untuk sinkron data offline ke server" : "Sedang Offline - transaksi tersimpan di perangkat"}
      >
        {isOnline ? (
          pendingCount > 0 ? (
            <>
              <AlertTriangle size={14} className="text-amber-600" />
              <span>{pendingCount} Pending Sync</span>
              <RefreshCw size={12} className={isSyncing ? "animate-spin" : ""} />
            </>
          ) : (
            <>
              <Wifi size={14} className="text-emerald-600" />
              <span>Online</span>
            </>
          )
        ) : (
          <>
            <WifiOff size={14} className="text-red-600" />
            <span>Mode Offline ({pendingCount} antrean)</span>
          </>
        )}
      </div>
    </div>
  )
}
