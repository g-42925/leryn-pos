"use client"

import { useEffect, useState, useCallback } from "react"
import { getOfflineOrdersByStatus } from "@/lib/offline-sync"
import { OfflineOrderCard } from "../components/offline-order-card"

export function OfflineActiveList() {
  const [offlineActives, setOfflineActives] = useState<any[]>([])

  const load = useCallback(async () => {
    const actives = await getOfflineOrdersByStatus("active")
    // Hanya tampilkan yang belum sync ke server
    const unsynced = actives.filter((o: any) => o.syncStatus !== "synced")
    setOfflineActives(unsynced)
  }, [])

  useEffect(() => {
    load()
    const interval = setInterval(load, 3000)
    return () => clearInterval(interval)
  }, [load])

  if (offlineActives.length === 0) return null

  return (
    <>
      {offlineActives.map((order) => (
        <OfflineOrderCard
          key={order.clientOrderId}
          order={order}
          onRefresh={load}
        />
      ))}
    </>
  )
}
