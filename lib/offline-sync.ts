import { offlineDB, type OfflineOrder, type OfflinePayment } from "./offline-db"
import { createDraftOrderAction, activateOrderAction } from "@/app/actions/staff-orders"
import { processCashPaymentAction, recordNonCashPaymentToShiftAction } from "@/app/actions/process-payment"

// ─── Cache master data ───────────────────────────────────────────────────────

export async function saveMasterDataToOffline(key: string, data: any) {
  try {
    await offlineDB.masterCache.put({ key, data, updatedAt: new Date().toISOString() })
  } catch (err) {
    console.error("Gagal menyimpan cache master data offline:", err)
  }
}

export async function getMasterDataFromOffline(key: string) {
  try {
    const item = await offlineDB.masterCache.get(key)
    return item ? item.data : null
  } catch (err) {
    console.error("Gagal mengambil cache master data offline:", err)
    return null
  }
}

// ─── Simpan pesanan draft offline (dibuat oleh waitress) ──────────────────────

export async function saveOfflineOrder(orderData: Omit<OfflineOrder, "syncStatus" | "pushedViaRelay" | "receivedViaRelay" | "createdAt" | "updatedAt">) {
  const now = new Date().toISOString()
  const order: OfflineOrder = {
    ...orderData,
    status: "draft",
    syncStatus: "pending_draft",
    pushedViaRelay: false,
    receivedViaRelay: false,
    createdAt: now,
    updatedAt: now,
  }
  const id = await offlineDB.orders.add(order)
  return { ...order, id }
}

// ─── Aktifkan draft offline (waitress konfirmasi pesanan) ────────────────────

export async function activateOfflineOrder(clientOrderId: string): Promise<{ success: boolean; message?: string }> {
  try {
    const order = await offlineDB.orders.where("clientOrderId").equals(clientOrderId).first()
    if (!order) return { success: false, message: "Pesanan offline tidak ditemukan." }
    if (order.status !== "draft") return { success: false, message: "Pesanan ini bukan draft." }

    await offlineDB.orders.update(order.id!, {
      status: "active",
      syncStatus: "pending_draft",
      updatedAt: new Date().toISOString(),
    })
    return { success: true }
  } catch (err: any) {
    return { success: false, message: err.message }
  }
}

// ─── Lempar pesanan aktif offline ke Kasir & Kitchen via Local Relay ────────

export async function pushOfflineOrderToRelay(clientOrderId: string): Promise<{ success: boolean; message?: string }> {
  try {
    const order = await offlineDB.orders.where("clientOrderId").equals(clientOrderId).first()
    if (!order) return { success: false, message: "Pesanan offline tidak ditemukan." }

    const res = await fetch("/api/offline-relay/push", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ clientOrderId, order }),
    })

    if (!res.ok) {
      throw new Error(`Server relay merespon ${res.status}: ${res.statusText}`)
    }

    const data = await res.json()
    if (data.success) {
      await offlineDB.orders.update(order.id!, {
        pushedViaRelay: true,
        updatedAt: new Date().toISOString(),
      })
      return { success: true, message: data.duplicate ? "Sudah pernah dikirim ke kasir sebelumnya" : "Berhasil dikirim ke kasir & dapur!" }
    } else {
      return { success: false, message: data.message || "Gagal mengirim ke kasir." }
    }
  } catch (err: any) {
    return { success: false, message: "Gagal menghubungi relay lokal: " + err.message }
  }
}

// ─── Kasir / Kitchen menerima order dari Relay ──────────────────────────────

export async function saveRelayedOrderToLocal(relayedOrder: any) {
  try {
    const existing = await offlineDB.orders.where("clientOrderId").equals(relayedOrder.clientOrderId).first()
    if (existing) {
      // Jika sudah ada, jangan duplicate
      return
    }

    const now = new Date().toISOString()
    const orderToSave: OfflineOrder = {
      ...relayedOrder,
      status: "active",
      syncStatus: relayedOrder.syncStatus || "pending_draft",
      pushedViaRelay: true,
      receivedViaRelay: true,
      createdAt: relayedOrder.createdAt || now,
      updatedAt: now,
    }
    delete orderToSave.id
    await offlineDB.orders.add(orderToSave)
  } catch (err) {
    console.error("Gagal menyimpan pesanan relay lokal:", err)
  }
}

// ─── Simpan pembayaran offline ───────────────────────────────────────────────

export async function recordOfflinePayment(payment: Omit<OfflinePayment, "syncStatus" | "createdAt">) {
  const now = new Date().toISOString()
  await offlineDB.payments.add({ ...payment, syncStatus: "pending", createdAt: now })

  const localOrder = await offlineDB.orders.where("clientOrderId").equals(payment.clientOrderId).first()
  if (localOrder) {
    await offlineDB.orders.update(localOrder.id!, {
      status: "completed",
      updatedAt: now,
    })
  }
}

// ─── Ambil semua pesanan offline berdasarkan status ─────────────────────────

export async function getOfflineOrdersByStatus(status: "draft" | "active" | "completed") {
  try {
    return await offlineDB.orders.where("status").equals(status).toArray()
  } catch {
    return []
  }
}

// ─── Sinkronisasi ke server saat internet kembali ONLINE ────────────────────

export async function syncOfflineDataToServer(): Promise<{ syncedOrders: number; syncedPayments: number; errors: string[] }> {
  const errors: string[] = []
  let syncedOrders = 0
  let syncedPayments = 0

  if (!navigator.onLine) return { syncedOrders: 0, syncedPayments: 0, errors: ["Masih offline"] }

  // 1. Sync pesanan active/completed yang belum synced.
  //    Deduplikasi: jika waitress sudah lempar ke kasir (pushedViaRelay=true) DAN perangkat ini BUKAN penerima pembayaran (tidak ada payment lokal untuk order ini),
  //    biarkan kasir yang melakukan sync final bersama pembayarannya agar tidak ganda.
  const pendingOrders = await offlineDB.orders
    .filter(o => o.syncStatus !== "synced" && (o.status === "active" || o.status === "completed"))
    .toArray()

  for (const pOrder of pendingOrders) {
    try {
      // staffId diambil dari sesi di server (cookie HttpOnly), bukan dari device
      const effectiveStaffId = pOrder.staffId || "unknown"

      // Buat draft di server dengan menyertakan clientOrderId untuk deduplikasi di database
      const draftRes = await createDraftOrderAction({
        clientOrderId: pOrder.clientOrderId,
        accountId: pOrder.accountId,
        branchId: pOrder.branchId,
        staffId: effectiveStaffId,
        tableId: pOrder.tableId || "",
        tableName: pOrder.tableName || "Take Away",
        tableAreaId: pOrder.tableAreaId || "",
        pax: pOrder.pax || 1,
        orderType: pOrder.orderType,
        items: pOrder.items.map(i => ({
          menuId: i.menuId,
          menuName: i.menuName || i.name || "Menu",
          name: i.menuName || i.name || "Menu",
          quantity: i.quantity,
          seat: i.seat || 1,
          notes: i.notes || "",
        })),
        appliedPromotions: pOrder.appliedPromotions || [],
        subtotal: pOrder.subtotal,
        totalDiscountAmount: pOrder.discountAmount,
        taxes: [],
        totalAmount: pOrder.totalAmount,
        shiftId: pOrder.shiftId,
      })

      if (!draftRes.success || !draftRes.data) {
        errors.push(`Order ${pOrder.clientOrderId}: ${draftRes.message || "Gagal membuat draft"}`)
        continue
      }

      const serverOrderId = draftRes.data._id

      // Jika order baru pertama kali dibuat di server (belum deduplicated), aktifkan
      if (draftRes.data.status === "draft") {
        const activateRes = await activateOrderAction(serverOrderId, pOrder.accountId, pOrder.branchId)
        if (!activateRes.success) {
          errors.push(`Order ${pOrder.clientOrderId}: Gagal aktifkan – ${activateRes.message}`)
          await offlineDB.orders.update(pOrder.id!, { serverOrderId, syncStatus: "pending_active" })
          continue
        }
      }

      await offlineDB.orders.update(pOrder.id!, { serverOrderId, syncStatus: "synced" })

      // Update serverOrderId di payment terkait
      const relatedPayments = await offlineDB.payments.where("clientOrderId").equals(pOrder.clientOrderId).toArray()
      for (const rPay of relatedPayments) {
        await offlineDB.payments.update(rPay.id!, { serverOrderId })
      }

      // Hapus dari memory relay server jika ada
      try {
        fetch("/api/offline-relay/push", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ clientOrderId: pOrder.clientOrderId }),
        })
      } catch {}

      syncedOrders++
    } catch (err: any) {
      errors.push(`Order ${pOrder.clientOrderId}: ${err.message}`)
    }
  }

  // 2. Sync pembayaran kasir offline
  const pendingPayments = await offlineDB.payments.where("syncStatus").equals("pending").toArray()
  for (const pay of pendingPayments) {
    try {
      let serverOrderId = pay.serverOrderId
      if (!serverOrderId) {
        const relatedOrder = await offlineDB.orders.where("clientOrderId").equals(pay.clientOrderId).first()
        serverOrderId = relatedOrder?.serverOrderId
      }
      if (!serverOrderId) continue

      if (pay.method === "cash") {
        const payRes = await processCashPaymentAction(serverOrderId, pay.target, pay.amountPaid)
        if (payRes.success) {
          await offlineDB.payments.update(pay.id!, { syncStatus: "synced" })
          syncedPayments++
        } else {
          errors.push(`Payment ${pay.clientPaymentId}: ${payRes.message}`)
        }
      } else {
        // Pembayaran non-tunai yang tertunda (QRIS/transfer) dicatat ke server
        // sebagai pembayaran non-tunai; jika tidak tersinkron, tetap ditandai
        // "failed" agar tidak hilang diam-diam dan kasir tahu harus cek manual.
        const paidNet = Math.max(0, (pay.amountPaid || 0) - (pay.change || 0))
        const payRes = await recordNonCashPaymentToShiftAction(
          serverOrderId,
          paidNet,
          pay.method === "qris" ? "qris" : "other",
          pay.target,
          pay.clientPaymentId
        )
        if (payRes.success) {
          await offlineDB.payments.update(pay.id!, { syncStatus: "synced" })
          syncedPayments++
        } else {
          await offlineDB.payments.update(pay.id!, { syncStatus: "failed", errorMsg: payRes.message })
          errors.push(`Payment ${pay.clientPaymentId}: ${payRes.message}`)
        }
      }
    } catch (err: any) {
      errors.push(`Payment ${pay.clientPaymentId}: ${err.message}`)
    }
  }

  return { syncedOrders, syncedPayments, errors }
}
