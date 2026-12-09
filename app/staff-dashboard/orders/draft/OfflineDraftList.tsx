"use client"

import { useEffect, useState, useCallback } from "react"
import { getOfflineOrdersByStatus } from "@/lib/offline-sync"
import { OfflineOrderCard } from "../components/offline-order-card"

export function OfflineDraftList() {
  const [offlineDrafts, setOfflineDrafts] = useState<any[]>([])

  const load = useCallback(async () => {
    const drafts = await getOfflineOrdersByStatus("draft")
    setOfflineDrafts(drafts)
  }, [])

  useEffect(() => {
    load()
    // Poll tiap 3 detik untuk mendeteksi pesanan offline baru
    const interval = setInterval(load, 3000)
    return () => clearInterval(interval)
  }, [load])

  if (offlineDrafts.length === 0) return null

  return (
    <>
      {offlineDrafts.map((order) => (
        <OfflineOrderCard
          key={order.clientOrderId}
          order={order}
          onRefresh={load}
        />
      ))}
    </>
  )
}
