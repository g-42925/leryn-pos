"use client"

import { useState, useEffect } from "react"
import { Search, ShoppingBag, Receipt, LogOut, ArrowLeft, GitMerge, Scissors, Banknote, QrCode, CreditCard, Utensils } from "lucide-react"
import { PaymentModal } from "@/app/staff-dashboard/orders/components/payment-modal"
import { MergeOrderModal } from "./components/MergeOrderModal"
import { UnmergeOrderModal } from "./components/UnmergeOrderModal"
import { StartShiftModal } from "./components/StartShiftModal"
import { CloseShiftModal } from "./components/CloseShiftModal"
import { CashManagementModal } from "./components/CashManagementModal"
import { useRouter } from "next/navigation"
import useGlobalState from "@/store/global"
import { offlineDB } from "@/lib/offline-db"
import { saveRelayedOrderToLocal } from "@/lib/offline-sync"
import { additionalQuantityLabel } from "@/lib/quantity-format"

interface CashierClientProps {
  activeOrders: any[]
  activeShift: any | null
}

type QuickMethod = "cash" | "qris" | "card"

const getKitchenState = (order: any): "ready" | "preparing" | "pending" | "served" | null => {
  const items: any[] = Array.isArray(order.items) ? order.items : []
  if (items.length === 0) return null

  const isFullyServed = (item: any) =>
    item.status === "served" || (item.servedQuantity ?? 0) >= item.quantity
  if (items.every(isFullyServed)) return "served"

  const unservedItems = items.filter((item) => !isFullyServed(item))
  if (unservedItems.every((item) => item.status === "ready")) return "ready"
  if (items.some((i) => i.status === "preparing" || i.status === "ready" || i.status === "served")) return "preparing"
  return "pending"
}

export function CashierClient({ activeOrders, activeShift: initialShift }: CashierClientProps) {
  const [offlineOrders, setOfflineOrders] = useState<any[]>([])

  // SSE Listener: terima pesanan real-time dari waitress via local relay
  useEffect(() => {
    const eventSource = new EventSource("/api/offline-relay/listen")
    eventSource.onmessage = async (event) => {
      try {
        const payload = JSON.parse(event.data)
        if (payload.type === "new_order" && payload.order) {
          await saveRelayedOrderToLocal(payload.order)
        }
      } catch (err) {
        // ignore heartbeat / non-json
      }
    }
    return () => {
      eventSource.close()
    }
  }, [])

  useEffect(() => {
    const loadOfflineOrders = async () => {
      try {
        const offList = await offlineDB.orders.where("status").equals("active").filter(o => o.syncStatus !== "synced").toArray()
        // Format agar cocok dengan format order di CashierClient
        const mapped = offList.map(o => ({
          ...o,
          _id: o.serverOrderId || o.clientOrderId,
          isOffline: true,
          tableId: { name: o.tableName || "Take Away" }
        }))
        setOfflineOrders(mapped)
      } catch (e) {
        console.error("Gagal load order offline", e)
      }
    }
    loadOfflineOrders()
    const timer = setInterval(loadOfflineOrders, 4000)
    return () => clearInterval(timer)
  }, [])
  const router = useRouter()
  const staffLogout = useGlobalState((s) => s.staffLogout)
  const [currentShift, setCurrentShift] = useState<any | null>(initialShift)
  const [search, setSearch] = useState("")
  const [selectedOrder, setSelectedOrder] = useState<any | null>(null)
  const [showPaymentModal, setShowPaymentModal] = useState(false)
  const [quickMethod, setQuickMethod] = useState<QuickMethod | undefined>(undefined)
  const [showMergeModal, setShowMergeModal] = useState(false)
  const [showUnmergeModal, setShowUnmergeModal] = useState(false)
  const [showCloseShiftModal, setShowCloseShiftModal] = useState(false)
  const [showCashModal, setShowCashModal] = useState(false)

  // Sync currentShift with updated activeShift data from server
  useEffect(() => {
    setCurrentShift(initialShift)
  }, [initialShift])

  // Polling for new/updated orders
  useEffect(() => {
    const interval = setInterval(() => {
      router.refresh()
    }, 10000)
    return () => clearInterval(interval)
  }, [router])

  // Gabungkan pesanan server dan pesanan offline
  const combinedOrders = [
    ...activeOrders,
    ...offlineOrders.filter(off => !activeOrders.some(on => on._id === off.serverOrderId || on._id === off.clientOrderId))
  ]

  // Sync selectedOrder dengan combinedOrders
  useEffect(() => {
    if (selectedOrder) {
      const updatedOrder = combinedOrders.find(o => o._id === selectedOrder._id || (o.clientOrderId && o.clientOrderId === selectedOrder.clientOrderId))
      if (updatedOrder) {
        setSelectedOrder(updatedOrder)
      } else {
        // If order disappears (e.g. becomes completed), reset selection
        setSelectedOrder(null)
        setShowPaymentModal(false)
      }
    }
  }, [combinedOrders])

  const filteredOrders = combinedOrders.filter((o) => {
    if (!search) return true
    const searchLower = search.toLowerCase()
    const isTableMatch = o.tableName?.toLowerCase().includes(searchLower)
    const isIdMatch = o._id.toLowerCase().includes(searchLower)
    return isTableMatch || isIdMatch
  })

  // Format IDR
  const fmt = (n: number) =>
    new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(n)

  // Calculate unpaid amount
  const getUnpaidAmount = (order: any) => {
    const paid = (order.payments || []).reduce((acc: number, p: any) => acc + p.amount, 0)
    return order.totalAmount - paid
  }

  // Check if order has merged items AND is still fully active (not partially_paid)
  // Un-merge is restricted to fully active orders to avoid accounting complications
  const hasMergedItems =
    selectedOrder?.status === "active" &&
    selectedOrder?.items?.some((i: any) => !!i.mergedFromOrderId)

  const handleLogout = async () => {
    await staffLogout()
    window.location.href = "/home"
  }

  const anyModalOpen = showPaymentModal || showMergeModal || showUnmergeModal || showCloseShiftModal || showCashModal

  const openPayment = (method?: QuickMethod) => {
    setQuickMethod(method)
    setShowPaymentModal(true)
  }

  const billBreakdown = selectedOrder ? (
    <div className="space-y-2">
      <div className="flex justify-between text-sm">
        <span className="text-[#5A6672]">Subtotal</span>
        <span className="font-medium text-[#141C24] tabular-nums">{fmt(selectedOrder.subtotal)}</span>
      </div>
      {selectedOrder.totalDiscountAmount > 0 && (
        <div className="flex justify-between text-sm text-[#0B6E4F]">
          <span>Diskon</span>
          <span className="tabular-nums">-{fmt(selectedOrder.totalDiscountAmount)}</span>
        </div>
      )}
      {selectedOrder.serviceCharges?.filter((sc: any) => Number(sc.amount) !== 0).map((sc: any, idx: number) => (
        <div key={`sc-${idx}`} className="flex justify-between text-sm">
          <span className="text-[#5A6672]">{sc.name} ({sc.percentage}%)</span>
          <span className="font-medium text-[#141C24] tabular-nums">{fmt(sc.amount)}</span>
        </div>
      ))}
      {selectedOrder.taxes?.map((tax: any, idx: number) => {
        const included = Number(tax.included) || 0
        const charged = Math.max(0, Number(tax.amount) - included)
        return (
          <div key={idx} className="space-y-1">
            {charged > 0 && (
              <div className="flex justify-between text-sm">
                <span className="text-[#5A6672]">{tax.name} ({tax.percentage}%)</span>
                <span className="font-medium text-[#141C24] tabular-nums">{fmt(charged)}</span>
              </div>
            )}
            {included > 0 && (
              <div className="flex justify-between text-xs text-[#5A6672] italic">
                <span>{tax.name} ({tax.percentage}%) termasuk harga menu</span>
                <span className="tabular-nums">{fmt(included)}</span>
              </div>
            )}
          </div>
        )
      })}
      {selectedOrder.payments?.length > 0 && (
        <div className="flex justify-between text-sm text-[#0B6E4F] font-medium">
          <span>Telah Dibayar</span>
          <span className="tabular-nums">-{fmt(selectedOrder.payments.reduce((a: number, p: any) => a + p.amount, 0))}</span>
        </div>
      )}
    </div>
  ) : null

  const mergeActions = (
    <>
      {activeOrders.length > 1 && (
        <button
          onClick={() => setShowMergeModal(true)}
          className="w-full min-h-[44px] py-2.5 bg-white hover:bg-[#F5F7F9] text-[#141C24] border border-[#E2E8ED] rounded-[10px] font-semibold text-sm transition-colors flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B6E4F]"
        >
          <GitMerge size={18} className="text-[#0B6E4F]" />
          Gabung dengan Meja Lain
        </button>
      )}
      {hasMergedItems && (
        <button
          onClick={() => setShowUnmergeModal(true)}
          className="w-full min-h-[44px] py-2.5 bg-[#FFF1F2] hover:bg-[#FFE4E6] text-[#9F1239] border border-[#FECDD3] rounded-[10px] font-semibold text-sm transition-colors flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B6E4F]"
        >
          <Scissors size={18} />
          Pisahkan Tagihan
        </button>
      )}
    </>
  )

  return (
    <>
      {/* Blokir akses kasir jika shift belum dibuka */}
      {!currentShift && (
        <StartShiftModal onShiftOpened={(shift) => setCurrentShift(shift)} />
      )}
      <header className={`bg-white border-b border-[#E2E8ED] z-10 shrink-0 ${anyModalOpen ? "invisible" : ""}`}>
        <div className="flex flex-wrap items-center gap-3 px-4 py-3 sm:flex-nowrap sm:gap-5 sm:px-6">
          <a href="/staff-login" title="Ganti Mode Kerja" aria-label="Ganti Mode Kerja" className="w-11 h-11 shrink-0 flex items-center justify-center rounded-[10px] text-[#5A6672] hover:bg-[#F5F7F9] hover:text-[#141C24] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B6E4F] transition-colors">
            <ArrowLeft size={20} />
          </a>

          <div className="hidden sm:block shrink-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#0B6E4F]">Modul Kasir</p>
            <h1 className="text-lg font-bold text-[#141C24] leading-tight">Kasir</h1>
          </div>

          <div className="order-last w-full sm:order-none sm:flex-1 sm:max-w-md">
            <div className="relative w-full">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <Search size={18} className="text-[#5A6672]" />
              </div>
              <input
                type="text"
                placeholder="Cari pesanan (No Meja / ID)..."
                aria-label="Cari pesanan"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full min-h-[44px] pl-10 pr-4 py-2.5 bg-[#F5F7F9] border border-[#E2E8ED] rounded-[10px] text-sm text-[#141C24] placeholder:text-[#7A8691] focus:outline-none focus:ring-2 focus:ring-[#0B6E4F] focus:border-[#0B6E4F] transition-all"
              />
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 ml-auto shrink-0">
            {currentShift && (
              <>
                <button
                  onClick={() => setShowCashModal(true)}
                  aria-label="Manajemen Kas"
                  className="min-h-[44px] px-3 sm:px-4 py-2 bg-white text-[#141C24] rounded-[10px] font-semibold text-xs sm:text-sm flex items-center gap-1.5 sm:gap-2 whitespace-nowrap hover:bg-[#F5F7F9] border border-[#E2E8ED] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B6E4F] transition-colors"
                >
                  <Banknote size={16} className="shrink-0 text-[#0B6E4F]" />
                  <span className="sm:hidden">Kas</span>
                  <span className="hidden sm:inline">Manajemen Kas</span>
                </button>
                <button
                  id="btn-close-shift"
                  onClick={() => setShowCloseShiftModal(true)}
                  className="min-h-[44px] px-3 sm:px-4 py-2 bg-[#FFFBEB] text-[#78350F] rounded-[10px] font-semibold text-xs sm:text-sm flex items-center gap-1.5 sm:gap-2 whitespace-nowrap hover:bg-[#FEF3C7] border border-[#FDE68A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B6E4F] transition-colors"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0"><circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" /></svg>
                  Tutup Shift
                </button>
              </>
            )}
            <button onClick={handleLogout} className="min-h-[44px] px-3 sm:px-4 py-2 bg-[#FEF2F2] text-[#991B1B] rounded-[10px] font-semibold text-xs sm:text-sm flex items-center gap-1.5 sm:gap-2 whitespace-nowrap hover:bg-[#FEE2E2] border border-[#FECACA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B6E4F] transition-colors">
              <LogOut size={16} className="shrink-0" /> <span className="hidden sm:inline">Keluar</span>
            </button>
          </div>
        </div>
      </header>

      <main className={`flex-1 flex overflow-hidden min-h-0 ${anyModalOpen ? "invisible" : ""}`}>
        {/* Kolom Kiri: Daftar Pesanan */}
        <section className={`flex-1 min-w-0 border-r border-[#E2E8ED] bg-[#F5F7F9] overflow-y-auto p-3 sm:p-6 ${selectedOrder ? "max-md:invisible" : ""}`} aria-label="Antrean pesanan">
          {filteredOrders.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-center text-[#5A6672] px-4">
              <div className="w-14 h-14 rounded-[10px] bg-white border border-[#E2E8ED] flex items-center justify-center mb-4">
                <ShoppingBag size={26} className="text-[#0B6E4F]" />
              </div>
              <p className="font-bold text-lg text-[#141C24]">
                {search ? "Pesanan tidak ditemukan" : "Belum ada pesanan aktif"}
              </p>
              <p className="text-sm mt-1 max-w-xs">
                {search ? "Coba kata kunci lain atau periksa nomor meja." : "Pesanan muncul di sini setelah waitress mengonfirmasi draft menjadi active."}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3 sm:gap-4">
              {filteredOrders.map((order: any) => {
                const isSelected = selectedOrder?._id === order._id
                const kitchen = getKitchenState(order)
                const additionalsCount = (order.items || []).reduce(
                  (acc: number, item: any) => acc + (item.additionals?.length || 0),
                  0
                )
                return (
                  <button
                    key={order._id}
                    type="button"
                    onClick={() => setSelectedOrder(order)}
                    aria-pressed={isSelected}
                    className={`text-left bg-white rounded-[10px] p-4 border transition-all cursor-pointer flex flex-col justify-between focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B6E4F] ${isSelected
                      ? "border-[#0B6E4F] ring-2 ring-[#0B6E4F]/20 shadow-md"
                      : "border-[#E2E8ED] shadow-sm hover:border-[#0B6E4F]/50 hover:shadow-md"
                      }`}
                  >
                    <div>
                      <div className="flex justify-between items-start gap-2 mb-2">
                        <div className="min-w-0">
                          <h3 className={`font-bold text-lg truncate ${isSelected ? "text-[#0B6E4F]" : "text-[#141C24]"}`}>
                            {order.tableId ? order.tableName : (order.orderType === "take-away" ? "Bungkus/Takeaway" : "Tanpa Meja")}
                          </h3>
                          <p className="text-xs text-[#5A6672] mt-0.5 font-mono">#{order.orderNumber ? order.orderNumber : order._id.slice(-6).toUpperCase()}</p>
                        </div>
                        <span className={`shrink-0 px-2 py-1 rounded-md text-[11px] font-semibold ${order.status === "partially_paid" ? "bg-[#E6F2EE] text-[#0B6E4F]" : "bg-[#FEF3C7] text-[#78350F]"}`}>
                          {order.status === "partially_paid" ? "Bayar Sebagian" : "Belum Dibayar"}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm text-[#5A6672] mb-4">
                        <span className="flex items-center gap-1.5">
                          <ShoppingBag size={14} /> {order.items?.length || 0} Menu ({order.pax} Pax)
                        </span>
                        {additionalsCount > 0 && (
                          <span className="text-xs font-medium text-[#141C24]">{additionalsCount} tambahan</span>
                        )}
                        {kitchen === "ready" && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#0B6E4F] text-white text-[11px] font-semibold">
                            <Utensils size={11} /> Siap antar
                          </span>
                        )}
                        {kitchen === "served" && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#E6F2EE] text-[#0B6E4F] text-[11px] font-semibold">
                            <Utensils size={11} /> Sudah diantar
                          </span>
                        )}
                        {kitchen === "preparing" && (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-white border border-[#E2E8ED] text-[#5A6672] text-[11px] font-medium">
                            Diproses dapur
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="pt-3 border-t border-[#E2E8ED] flex items-baseline justify-between gap-2">
                      <span className="text-xs text-[#5A6672] font-medium">Sisa Tagihan</span>
                      <span className="font-bold text-[#141C24] text-lg tabular-nums">{fmt(getUnpaidAmount(order))}</span>
                    </div>
                  </button>
                )
              })}
            </div>
          )}
        </section>

        {/* Kolom Kanan: Detail Checkout */}
        <aside className={`bg-white flex flex-col ${selectedOrder
          ? "fixed inset-0 z-[55] h-[100dvh] pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] bg-white md:static md:inset-auto md:z-auto md:h-auto md:w-[400px] lg:w-[420px] md:shrink-0 md:border-l md:border-[#E2E8ED] md:pt-0 md:pb-0"
          : "hidden md:flex md:w-[400px] lg:w-[420px] md:shrink-0 md:border-l md:border-[#E2E8ED]"
          }`}>
          {!selectedOrder ? (
            <div className="p-6 flex items-center justify-center bg-[#F5F7F9] h-full">
              <div className="text-center max-w-[240px]">
                <div className="w-12 h-12 mx-auto rounded-[10px] bg-white border border-[#E2E8ED] flex items-center justify-center mb-3">
                  <Receipt size={22} className="text-[#0B6E4F]" />
                </div>
                <h2 className="text-base font-bold text-[#141C24]">Pilih Pesanan</h2>
                <p className="text-sm text-[#5A6672] mt-1">Pilih salah satu meja di antrean untuk melihat rincian dan menutup transaksi.</p>
              </div>
            </div>
          ) : (
            <div className="flex flex-col h-full min-h-0">
              <div className="px-4 py-3 sm:p-5 border-b border-[#E2E8ED] bg-white shrink-0">
                <div className="flex justify-between items-start gap-2 mb-1">
                  <div className="flex items-center gap-2 min-w-0">
                    <button
                      onClick={() => setSelectedOrder(null)}
                      aria-label="Kembali ke daftar pesanan"
                      className="md:hidden w-11 h-11 -ml-2 shrink-0 flex items-center justify-center rounded-[10px] text-[#5A6672] hover:bg-[#F5F7F9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B6E4F] transition-colors"
                    >
                      <ArrowLeft size={20} />
                    </button>
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#0B6E4F]">Rincian tagihan</p>
                      <h2 className="text-lg sm:text-xl font-bold text-[#141C24] truncate">
                        {selectedOrder.tableId ? selectedOrder.tableName : (selectedOrder.orderType === "take-away" ? "Takeaway" : "Order")}
                      </h2>
                    </div>
                  </div>
                  <span className="text-xs sm:text-sm font-mono text-[#5A6672] shrink-0 mt-2">#{selectedOrder.orderNumber ? selectedOrder.orderNumber : selectedOrder._id.slice(-6).toUpperCase()}</span>
                </div>
                <p className="text-sm text-[#5A6672] flex items-center gap-2 mt-1">
                  <span className={`w-2 h-2 rounded-full ${selectedOrder.status === "partially_paid" ? "bg-[#0B6E4F]" : "bg-[#B45309]"}`}></span>
                  {selectedOrder.status === "partially_paid" ? "Sebagian Dibayar" : "Active"}
                  <span className="md:hidden">· {selectedOrder.items?.length || 0} Menu · {selectedOrder.pax} Pax</span>
                </p>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-5 space-y-3 bg-[#F5F7F9]">
                {selectedOrder.items.map((item: any, idx: number) => {
                  const additionals: any[] = Array.isArray(item.additionals) ? item.additionals : []
                  const addTotal = additionals.reduce((a: number, x: any) => a + Number(x.price || 0), 0)
                  const isPaid = item.paidQuantity >= item.quantity
                  return (
                    <div
                      key={idx}
                      className={`bg-white rounded-[10px] border border-[#E2E8ED] p-3 ${isPaid ? "opacity-50" : ""}`}
                    >
                      <div className="flex justify-between items-start gap-3">
                        <div className="min-w-0">
                          <p className={`font-semibold text-sm text-[#141C24] ${isPaid ? "line-through" : ""}`}>
                            <span className="text-[#0B6E4F] font-bold">{item.quantity}x</span> {item.menuName}
                          </p>
                          {isPaid && <p className="text-[11px] text-[#5A6672] mt-0.5">Sudah dibayar</p>}
                        </div>
                        <p className="font-semibold text-sm text-[#141C24] tabular-nums shrink-0">{fmt((Number(item.price || 0) + addTotal) * Number(item.quantity || 0))}</p>
                      </div>
                      {additionals.length > 0 && (
                        <ul className="mt-2 pt-2 border-t border-dashed border-[#E2E8ED] space-y-1" aria-label={`Tambahan untuk ${item.menuName}`}>
                          {additionals.map((add: any, i: number) => {
                            const addQty = Math.max(1, Math.floor(Number(add.quantity) || 1))
                            const addPrice = Number(add.price || 0)
                            const addUnit = Number(add.unitPrice) || addPrice / addQty
                            const qtyLabel = additionalQuantityLabel(add)
                            return (
                              <li key={i} className="flex justify-between gap-3 text-xs text-[#5A6672]">
                                <span className="min-w-0 break-words">+ {add.name}{qtyLabel ? ` ${qtyLabel}` : ""}</span>
                                <span className="shrink-0 tabular-nums text-[#141C24]">
                                  {fmt(addPrice)}
                                  {addQty > 1 && <span className="text-[#5A6672]"> ({qtyLabel} × {fmt(addUnit)})</span>}
                                </span>
                              </li>
                            )
                          })}
                        </ul>
                      )}
                    </div>
                  )
                })}

                <div className="md:hidden bg-white rounded-[10px] border border-[#E2E8ED] p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#0B6E4F] mb-2">Rincian tagihan</p>
                  {billBreakdown}
                </div>
                <div className="md:hidden space-y-2 pb-1">{mergeActions}</div>
              </div>

              <div className="shrink-0 border-t border-[#E2E8ED] bg-white px-4 pt-3 pb-3 sm:p-5 space-y-3 sm:space-y-4">
                <div className="hidden md:block">{billBreakdown}</div>
                <div className="flex justify-between items-baseline">
                  <span className="text-sm font-semibold text-[#141C24]">Sisa Tagihan</span>
                  <span className="text-2xl sm:text-[28px] font-bold text-[#0B6E4F] tabular-nums leading-none">
                    {fmt(getUnpaidAmount(selectedOrder))}
                  </span>
                </div>

                <div className="space-y-2">
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => openPayment("cash")}
                      className="min-h-[44px] px-2 py-2 rounded-[10px] border border-[#E2E8ED] bg-white hover:border-[#0B6E4F] hover:bg-[#F5F7F9] text-[#141C24] text-xs font-semibold flex items-center justify-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B6E4F] transition-colors"
                    >
                      <Banknote size={16} className="text-[#0B6E4F]" /> Tunai
                    </button>
                    <button
                      type="button"
                      onClick={() => openPayment("qris")}
                      className="min-h-[44px] px-2 py-2 rounded-[10px] border border-[#E2E8ED] bg-white hover:border-[#0B6E4F] hover:bg-[#F5F7F9] text-[#141C24] text-xs font-semibold flex items-center justify-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B6E4F] transition-colors"
                    >
                      <QrCode size={16} className="text-[#0B6E4F]" /> QRIS
                    </button>
                    <button
                      type="button"
                      onClick={() => openPayment("card")}
                      className="min-h-[44px] px-2 py-2 rounded-[10px] border border-[#E2E8ED] bg-white hover:border-[#0B6E4F] hover:bg-[#F5F7F9] text-[#141C24] text-xs font-semibold flex items-center justify-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B6E4F] transition-colors"
                    >
                      <CreditCard size={16} className="text-[#0B6E4F]" /> Kartu
                    </button>
                  </div>

                  <button
                    onClick={() => openPayment()}
                    className="w-full min-h-[52px] py-3.5 bg-[#0B6E4F] hover:bg-[#095A41] text-white rounded-[10px] font-bold text-base shadow-sm transition-colors flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B6E4F] focus-visible:ring-offset-2"
                  >
                    <Receipt size={18} />
                    Proses Pembayaran
                  </button>
                </div>
                <div className="hidden md:block space-y-2">{mergeActions}</div>
              </div>
            </div>
          )}
        </aside>
      </main>

      {showPaymentModal && selectedOrder && (
        <PaymentModal
          order={selectedOrder}
          quickMethod={quickMethod}
          onClose={() => {
            setShowPaymentModal(false)
            setQuickMethod(undefined)
            router.refresh()
            setSelectedOrder(null)
          }}
        />
      )}

      {showMergeModal && selectedOrder && (
        <MergeOrderModal
          targetOrder={selectedOrder}
          allActiveOrders={activeOrders}
          onClose={() => setShowMergeModal(false)}
          onSuccess={(updatedOrder) => {
            setSelectedOrder(updatedOrder)
          }}
        />
      )}

      {showUnmergeModal && selectedOrder && (
        <UnmergeOrderModal
          mergedOrder={selectedOrder}
          onClose={() => setShowUnmergeModal(false)}
          onSuccess={(updatedOrder) => {
            setSelectedOrder(updatedOrder)
          }}
        />
      )}

      {showCloseShiftModal && currentShift && (
        <CloseShiftModal
          shift={currentShift}
          onClose={() => setShowCloseShiftModal(false)}
          onShiftClosed={() => {
            setCurrentShift(null)
            setShowCloseShiftModal(false)
            setSelectedOrder(null)
            setShowPaymentModal(false)
          }}
        />
      )}

      {showCashModal && currentShift && (
        <CashManagementModal
          shiftId={currentShift._id}
          onClose={() => setShowCashModal(false)}
        />
      )}
    </>
  )
}
