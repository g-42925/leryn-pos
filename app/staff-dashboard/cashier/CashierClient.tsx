"use client"

import { useState, useEffect } from "react"
import { Search, ShoppingBag, Receipt, LogOut, ArrowLeft, GitMerge, Scissors, LayoutDashboard } from "lucide-react"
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

interface CashierClientProps {
  activeOrders: any[]
  activeShift: any | null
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

  return (
    <>
      {/* Blokir akses kasir jika shift belum dibuka */}
      {!currentShift && (
        <StartShiftModal onShiftOpened={(shift) => setCurrentShift(shift)} />
      )}
      <header className="bg-white border-b shadow-sm z-10 shrink-0">
        <div className="flex flex-wrap items-center gap-2 px-3 py-2.5 sm:flex-nowrap sm:gap-4 sm:px-6 sm:py-4">
          <a href="/staff-login" title="Ganti Mode Kerja" aria-label="Ganti Mode Kerja" className="w-10 h-10 shrink-0 flex items-center justify-center rounded-full hover:bg-slate-100 text-slate-500 transition-colors">
            <ArrowLeft size={20} />
          </a>

          <div className="order-last w-full sm:order-none sm:flex-1 sm:max-w-md sm:mx-6">
            <div className="relative w-full">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <Search size={18} className="text-slate-400" />
              </div>
              <input
                type="text"
                placeholder="Cari pesanan (No Meja / ID)..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 bg-slate-100 border-none rounded-xl text-sm focus:ring-2 focus:ring-blue-500 transition-all outline-none"
              />
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 ml-auto shrink-0">
            {currentShift && (
              <>
                <button
                  onClick={() => setShowCashModal(true)}
                  aria-label="Manajemen Kas"
                  className="min-h-[40px] px-3 sm:px-4 py-2 bg-indigo-50 text-indigo-700 rounded-xl font-bold text-xs sm:text-sm flex items-center gap-1.5 sm:gap-2 whitespace-nowrap hover:bg-indigo-100 border border-indigo-200 transition-colors"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0"><rect width="20" height="12" x="2" y="6" rx="2" /><circle cx="12" cy="12" r="2" /><path d="M6 12h.01M18 12h.01" /></svg>
                  <span className="sm:hidden">Kas</span>
                  <span className="hidden sm:inline">Manajemen Kas</span>
                </button>
                <button
                  id="btn-close-shift"
                  onClick={() => setShowCloseShiftModal(true)}
                  className="min-h-[40px] px-3 sm:px-4 py-2 bg-amber-50 text-amber-700 rounded-xl font-bold text-xs sm:text-sm flex items-center gap-1.5 sm:gap-2 whitespace-nowrap hover:bg-amber-100 border border-amber-200 transition-colors"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0"><circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" /></svg>
                  Tutup Shift
                </button>
              </>
            )}
            <button onClick={handleLogout} className="min-h-[40px] px-3 sm:px-4 py-2 bg-red-50 text-red-600 rounded-xl font-bold text-xs sm:text-sm flex items-center gap-1.5 sm:gap-2 whitespace-nowrap hover:bg-red-100 transition-colors">
              <LogOut size={16} className="shrink-0" /> <span className="hidden sm:inline">Keluar</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 flex overflow-hidden min-h-0">
        {/* Kolom Kiri: Daftar Pesanan */}
        <section className="flex-1 min-w-0 border-r bg-[#f8fafc] overflow-y-auto p-3 sm:p-6">
          {filteredOrders.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-slate-400">
              <ShoppingBag size={48} className="mb-4 opacity-50" />
              <p className="font-medium text-lg text-slate-500">
                {search ? "Pesanan tidak ditemukan" : "Belum ada pesanan aktif"}
              </p>
              <p className="text-sm">
                {search ? "Coba kata kunci lain." : "Tunggu Waitress mengonfirmasi pesanan (Draft ke Active)."}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3 sm:gap-4">
              {filteredOrders.map((order: any) => {
                const isSelected = selectedOrder?._id === order._id
                return (
                  <div
                    key={order._id}
                    onClick={() => setSelectedOrder(order)}
                    className={`bg-white rounded-2xl p-4 sm:p-5 border transition-all cursor-pointer group flex flex-col justify-between ${isSelected ? "border-blue-500 shadow-md ring-2 ring-blue-500/20" : "shadow-sm hover:shadow-md hover:border-blue-300"
                      }`}
                  >
                    <div>
                      <div className="flex justify-between items-start mb-3">
                        <div>
                          <h3 className={`font-bold text-lg transition-colors ${isSelected ? "text-blue-700" : "text-slate-800 group-hover:text-blue-600"}`}>
                            {order.tableId ? order.tableName : (order.orderType === "take-away" ? "Bungkus/Takeaway" : "Tanpa Meja")}
                          </h3>
                          <p className="text-xs text-slate-500 mt-0.5 font-mono">#{order.orderNumber ? order.orderNumber : order._id.slice(-6).toUpperCase()}</p>
                        </div>
                        <span className={`px-2.5 py-1 rounded-lg text-xs font-bold ${order.status === "partially_paid" ? "bg-blue-100 text-blue-700" : "bg-amber-100 text-amber-700"}`}>
                          {order.status === "partially_paid" ? "Bayar Sebagian" : "Belum Dibayar"}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 text-sm text-slate-600 mb-4">
                        <ShoppingBag size={14} /> {order.items?.length || 0} Item Menu ({order.pax} Pax)
                      </div>
                    </div>

                    <div className="pt-3 border-t flex items-center justify-between">
                      <span className="text-xs text-slate-500 font-medium">Sisa Tagihan</span>
                      <span className="font-bold text-slate-800 text-lg">{fmt(getUnpaidAmount(order))}</span>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </section>

        {/* Kolom Kanan: Detail Checkout */}
        <aside className={`bg-white flex flex-col z-30 ${selectedOrder
          ? "fixed inset-0 md:static md:inset-auto md:w-[420px] md:shrink-0 md:shadow-[-4px_0_15px_rgba(0,0,0,0.03)]"
          : "hidden md:flex md:w-[420px] md:shrink-0 md:shadow-[-4px_0_15px_rgba(0,0,0,0.03)]"
          }`}>
          {!selectedOrder ? (
            <div className="p-6 border-b flex items-center justify-center bg-slate-50/50 h-full">
              <div className="text-center">
                <ShoppingBag size={48} className="mx-auto text-slate-300 mb-3" />
                <h2 className="text-lg font-bold text-slate-600">Pilih Pesanan</h2>
                <p className="text-sm text-slate-500 mt-1">Pilih pesanan dari daftar untuk melanjutkan proses pembayaran.</p>
              </div>
            </div>
          ) : (
            <div className="flex flex-col h-full min-h-0">
              <div className="p-4 sm:p-5 border-b bg-slate-50">
                <div className="flex justify-between items-start gap-2 mb-1">
                  <div className="flex items-center gap-2 min-w-0">
                    <button
                      onClick={() => setSelectedOrder(null)}
                      aria-label="Kembali ke daftar pesanan"
                      className="md:hidden w-9 h-9 -ml-1 shrink-0 flex items-center justify-center rounded-full text-slate-600 hover:bg-slate-200/70 active:bg-slate-200 transition-colors"
                    >
                      <ArrowLeft size={20} />
                    </button>
                    <h2 className="text-lg sm:text-xl font-bold text-slate-800 truncate">
                      {selectedOrder.tableId ? selectedOrder.tableName : (selectedOrder.orderType === "take-away" ? "Takeaway" : "Order")}
                    </h2>
                  </div>
                  <span className="text-xs sm:text-sm font-mono text-slate-500 shrink-0 mt-2 md:mt-0">#{selectedOrder.orderNumber ? selectedOrder.orderNumber : selectedOrder._id.slice(-6).toUpperCase()}</span>
                </div>
                <p className="text-sm text-slate-500 flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                  {selectedOrder.status === "partially_paid" ? "Sebagian Dibayar" : "Active"}
                </p>
              </div>

              <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
                <div className="space-y-3">
                  {selectedOrder.items.map((item: any, idx: number) => {
                    const addTotal = (item.additionals || []).reduce((a: number, x: any) => a + x.price, 0)
                    const isPaid = item.paidQuantity >= item.quantity
                    return (
                      <div key={idx} className={`flex justify-between items-start ${isPaid ? 'opacity-50 line-through' : ''}`}>
                        <div>
                          <p className="font-medium text-sm text-slate-800">{item.quantity}x {item.menuName}</p>
                          {item.additionals?.map((add: any, i: number) => (
                            <p key={i} className="text-xs text-slate-500">+ {add.name}</p>
                          ))}
                        </div>
                        <p className="font-semibold text-sm text-slate-700">{fmt((item.price + addTotal) * item.quantity)}</p>
                      </div>
                    )
                  })}
                </div>
              </div>

              <div className="p-4 sm:p-5 border-t bg-slate-50 space-y-4 shrink-0">
                <div className="space-y-2">
                  <div className="flex justify-between text-sm">
                    <span className="text-slate-500">Subtotal</span>
                    <span className="font-medium text-slate-700">{fmt(selectedOrder.subtotal)}</span>
                  </div>
                  {selectedOrder.totalDiscountAmount > 0 && (
                    <div className="flex justify-between text-sm text-emerald-600">
                      <span>Diskon</span>
                      <span>-{fmt(selectedOrder.totalDiscountAmount)}</span>
                    </div>
                  )}
                  {selectedOrder.taxes?.map((tax: any, idx: number) => (
                    <div key={idx} className="flex justify-between text-sm">
                      <span className="text-slate-500">{tax.name}</span>
                      <span className="font-medium text-slate-700">{fmt(tax.amount)}</span>
                    </div>
                  ))}
                  {selectedOrder.payments?.length > 0 && (
                    <div className="flex justify-between text-sm text-blue-600 font-medium">
                      <span>Telah Dibayar</span>
                      <span>-{fmt(selectedOrder.payments.reduce((a: number, p: any) => a + p.amount, 0))}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-lg font-black text-slate-800 pt-2 border-t border-slate-200">
                    <span>Sisa Tagihan</span>
                    <span className="text-blue-600">{fmt(getUnpaidAmount(selectedOrder))}</span>
                  </div>
                </div>

                <button
                  onClick={() => setShowPaymentModal(true)}
                  className="w-full py-4 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold shadow-lg shadow-blue-600/20 transition-all flex items-center justify-center gap-2"
                >
                  <Receipt size={18} />
                  Proses Pembayaran
                </button>
                {activeOrders.length > 1 && (
                  <button
                    onClick={() => setShowMergeModal(true)}
                    className="w-full py-3 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-xl font-bold transition-all flex items-center justify-center gap-2"
                  >
                    <GitMerge size={18} />
                    Gabung dengan Meja Lain
                  </button>
                )}
                {hasMergedItems && (
                  <button
                    onClick={() => setShowUnmergeModal(true)}
                    className="w-full py-3 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl font-bold transition-all flex items-center justify-center gap-2"
                  >
                    <Scissors size={18} />
                    Pisahkan Tagihan
                  </button>
                )}
              </div>
            </div>
          )}
        </aside>
      </main>

      {showPaymentModal && selectedOrder && (
        <PaymentModal
          order={selectedOrder}
          onClose={() => {
            setShowPaymentModal(false)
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
