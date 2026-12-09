import Dexie, { type Table } from "dexie"

export interface OfflineOrder {
  id?: number
  clientOrderId: string
  serverOrderId?: string
  accountId: string
  branchId: string
  staffId: string
  shiftId?: string
  tableId?: string
  tableName?: string
  tableAreaId?: string
  areaName?: string
  pax?: number
  orderType: "dine-in" | "take-away"
  // draft  → pesanan baru dibuat offline, belum dikonfirmasi
  // active → staf sudah aktifkan draft offline (belum sync ke server)
  // completed → pembayaran selesai offline
  // synced_draft   → sudah dikirim ke server sebagai draft (sementara)
  // synced_active  → sudah dikirim + diaktifkan di server
  status: "draft" | "active" | "completed" | "void"
  items: Array<{
    menuId: string
    menuName?: string
    name?: string
    price: number
    quantity: number
    seat?: number
    notes?: string
    paidQuantity?: number
  }>
  appliedPromotions?: any[]
  subtotal: number
  taxAmount: number
  discountAmount: number
  totalAmount: number
  // pending_draft  → perlu dibuat ke server sebagai draft lalu diaktifkan
  // pending_active → draft sudah ada di server, tinggal diaktifkan
  // synced         → selesai sync ke server
  syncStatus: "pending_draft" | "pending_active" | "synced"
  // Deduplication flags untuk mencegah order tampil dua kali
  pushedViaRelay: boolean    // waitress sudah push ke kasir via local relay
  receivedViaRelay: boolean  // kasir menerima order ini dari relay (bukan buat sendiri)
  createdAt: string
  updatedAt: string
}

export interface OfflinePayment {
  id?: number
  clientPaymentId: string
  clientOrderId: string
  serverOrderId?: string
  method: "cash" | "qris" | "transfer" | "other"
  target: number[] | "all" | { menuId: string; seat: number; quantity: number }[]
  amountPaid: number
  change: number
  syncStatus: "pending" | "synced" | "failed"
  errorMsg?: string
  createdAt: string
}

export interface CachedMasterData {
  key: string
  data: any
  updatedAt: string
}

class LerynOfflineDB extends Dexie {
  orders!: Table<OfflineOrder, number>
  payments!: Table<OfflinePayment, number>
  masterCache!: Table<CachedMasterData, string>

  constructor() {
    super("LerynOfflineDB")
    this.version(3).stores({
      orders: "++id, clientOrderId, serverOrderId, status, syncStatus, branchId",
      payments: "++id, clientPaymentId, clientOrderId, serverOrderId, syncStatus",
      masterCache: "key",
    })
  }
}

export const offlineDB = new LerynOfflineDB()
