"use client"

import { Clock, ReceiptText, MapPin, Hash, BadgeCheck, Loader2, Pencil } from "lucide-react"
import { useState } from "react"
import { activateOrderAction } from "@/app/actions/staff-orders"
import { useRouter } from "next/navigation"
import { PaymentModal } from "./payment-modal"
import { OrderDetailsModal } from "./order-details-modal"
import { EditDraftModal } from "./edit-draft-modal"
import type { Topping } from "@/components/ToppingPicker"
import { additionalQuantityLabel } from "@/lib/quantity-format"

export function OrderCard({ order, menus = [], categories = [], toppings = [] }: { order: any; menus?: any[]; categories?: any[]; toppings?: Topping[] }) {
  const router = useRouter()
  const [isActivating, setIsActivating] = useState(false)
  const [showPaymentModal, setShowPaymentModal] = useState(false)
  const [showDetailsModal, setShowDetailsModal] = useState(false)
  const [showEditModal, setShowEditModal] = useState(false)

  const handleActivate = async () => {
    if (!confirm("Yakin ingin mengaktifkan pesanan ini? Stok bahan baku akan otomatis dipotong.")) return;
    
    setIsActivating(true)
    const res = await activateOrderAction(order._id, order.accountId, order.branchId)
    setIsActivating(false)

    if (res.success) {
      alert("Pesanan berhasil diaktifkan!")
      router.refresh()
    } else {
      alert("Gagal mengaktifkan pesanan: " + res.message)
    }
  }

  const statusColors: Record<string, string> = {
    draft: "bg-amber-500",
    active: "bg-blue-500",
    partially_paid: "bg-orange-500",
    completed: "bg-emerald-500",
  }
  
  const statusLabel: Record<string, string> = {
    draft: "Draft",
    active: "Aktif",
    partially_paid: "Sebagian Dibayar",
    completed: "Selesai",
  }
  
  const statusColor = statusColors[order.status] || "bg-gray-500"

  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleTimeString("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
    })
  }

  const formatRupiah = (amount: number) => {
    return new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: "IDR",
      maximumFractionDigits: 0,
    }).format(amount)
  }

  const seatPayments = order.seatPayments || []
  const paidSeats = seatPayments.filter((sp: any) => sp.status === "paid")
  const unpaidSeats = seatPayments.filter((sp: any) => sp.status === "unpaid")
  const isPartiallyPaid = order.status === "partially_paid"
  const isActive = order.status === "active"

  return (
    <>
      <div className="bg-white rounded-2xl sm:rounded-3xl p-4 sm:p-5 shadow-sm ring-1 ring-gray-100 hover:shadow-lg transition-all flex flex-col gap-3 sm:gap-4 group min-w-0">
        <div className="flex justify-between items-start gap-2 border-b border-gray-100 pb-3 sm:pb-4">
          <div className="flex flex-col gap-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className={`w-2.5 h-2.5 rounded-full ${statusColor} shadow-sm`} />
              <span className="font-bold text-gray-900 text-lg">
                {order.orderType === "dine-in" ? "Dine In" : "Take Away"}
              </span>
              {isPartiallyPaid && (
                <span className="text-xs bg-orange-100 text-orange-700 font-semibold px-2 py-0.5 rounded-full border border-orange-200">
                  Sebagian Dibayar
                </span>
              )}
            </div>
            <div className="text-gray-500 text-sm font-medium flex items-center gap-1.5 flex-wrap">
              <Hash size={14} /> {order.orderNumber ? order.orderNumber : order._id.slice(-6).toUpperCase()}
              <span className="text-gray-300">•</span>
              <Clock size={14} /> {formatDate(order.createdAt)}
            </div>
          </div>
          
          {order.orderType === "dine-in" && order.tableName && (
            <div className="bg-teal-50 px-3 py-1.5 rounded-xl border border-teal-100 flex items-center gap-1.5 shrink-0 text-teal-800">
              <MapPin size={14} />
              <span className="font-extrabold text-sm">{order.tableName}</span>
            </div>
          )}
        </div>

        <div className="flex-1">
          <div className="flex items-center gap-2 text-sm font-semibold text-gray-400 mb-2">
            <ReceiptText size={16} /> <span className="uppercase tracking-wider text-xs">Pesanan</span>
          </div>
          <ul className="space-y-3">
            {order.items.slice(0, 3).map((item: any, idx: number) => (
              <li key={idx} className="flex justify-between items-start text-sm group-hover:text-gray-900">
                <div className="flex gap-2 min-w-0">
                  <span className="font-bold text-teal-600 bg-teal-50 px-1.5 rounded-md h-fit shrink-0">{item.quantity}x</span>
                  <span className="font-medium text-gray-700 leading-tight min-w-0 break-words">
                    {item.menuName}
                    {item.seat && (
                      <span className="ml-1 text-xs text-gray-400 font-normal">· Seat {item.seat}</span>
                    )}
                    {item.additionals?.length > 0 && (
                      <div className="text-xs text-gray-400 mt-0.5 font-normal">
                        + {item.additionals.map((a: any) => [a.name, additionalQuantityLabel(a)].filter(Boolean).join(" ")).join(", ")}
                      </div>
                    )}
                    {item.notes && (
                      <div className="text-xs text-amber-600/80 mt-0.5 italic flex gap-1">
                        <span>Catatan:</span> {item.notes}
                      </div>
                    )}
                  </span>
                </div>
              </li>
            ))}
            {order.items.length > 3 && (
              <li className="text-xs text-gray-400 font-medium italic mt-2">
                + {order.items.length - 3} pesanan lainnya
              </li>
            )}
          </ul>
        </div>

        {/* Seat payment progress for active/partially_paid */}
        {(isActive || isPartiallyPaid) && seatPayments.length > 0 && (
          <div className="bg-gray-50 rounded-2xl p-3 space-y-1.5">
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">Status Seat</p>
            <div className="flex flex-wrap gap-2">
              {seatPayments.map((sp: any) => (
                <div
                  key={sp.seatNo}
                  className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold ${
                    sp.status === "paid"
                      ? "bg-emerald-100 text-emerald-700 border border-emerald-200"
                      : "bg-gray-200 text-gray-600 border border-gray-300"
                  }`}
                >
                  {sp.status === "paid" ? <BadgeCheck size={12} /> : null}
                  Seat {sp.seatNo}
                </div>
              ))}
            </div>
            {isPartiallyPaid && (
              <p className="text-xs text-orange-600 font-medium mt-1">
                {paidSeats.length}/{seatPayments.length} seat terbayar
              </p>
            )}
          </div>
        )}

        <div className="pt-4 border-t border-gray-100 flex justify-between items-center gap-2 mt-auto">
          <span className="text-sm font-bold text-gray-400">Total</span>
          <span className="text-xl font-black text-teal-600">{formatRupiah(order.totalAmount)}</span>
        </div>

        {/* Activate button (draft) */}
        {order.status === "draft" && (
          <div className="pt-4 border-t border-gray-100 mt-2 flex flex-col gap-2">
            <div className="flex gap-2">
              <button
                onClick={() => setShowDetailsModal(true)}
                className="flex-1 py-3 sm:py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl font-bold transition-colors shadow-sm flex items-center justify-center text-sm"
              >
                Detail
              </button>
              <button
                onClick={() => setShowEditModal(true)}
                className="flex-1 py-3 sm:py-2.5 bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 rounded-xl font-bold transition-colors shadow-sm flex items-center justify-center gap-1.5 text-sm"
              >
                <Pencil size={14} />
                Edit
              </button>
            </div>
            <button 
              disabled={isActivating}
              onClick={handleActivate}
              className="w-full py-3 sm:py-2.5 bg-teal-500 hover:bg-teal-600 disabled:bg-teal-300 text-white rounded-xl font-bold transition-colors shadow-sm shadow-teal-500/20 flex items-center justify-center gap-2 text-sm"
            >
              {isActivating ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  Memproses...
                </>
              ) : (
                "Aktifkan Pesanan"
              )}
            </button>
          </div>
        )}

        {/* Active or partially_paid (Detail only) */}
        {(isActive || isPartiallyPaid) && (
          <div className="pt-4 border-t border-gray-100 mt-2">
            <button
              onClick={() => setShowDetailsModal(true)}
              className="w-full py-3 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl font-bold transition-colors shadow-sm flex items-center justify-center text-sm gap-2"
            >
              <ReceiptText size={16} />
              Lihat Detail Pesanan
            </button>
          </div>
        )}
        {/* Refund button (completed) */}
        {order.status === "completed" && (
          <div className="pt-4 border-t border-gray-100 mt-2">
            <button
              onClick={() => setShowDetailsModal(true)}
              className="w-full py-3 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl font-bold transition-colors shadow-sm flex items-center justify-center text-sm gap-2"
            >
              <ReceiptText size={16} />
              Detail & Refund
            </button>
          </div>
        )}
        
        {/* Void / Refund statuses (no buttons) */}
        {(order.status === "voided" || order.status === "refunded") && (
          <div className="pt-4 border-t border-gray-100 mt-2">
            <button
              onClick={() => setShowDetailsModal(true)}
              className="w-full py-3 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl font-bold transition-colors shadow-sm flex items-center justify-center text-sm gap-2"
            >
              Lihat Detail
            </button>
          </div>
        )}
      </div>

      {showPaymentModal && (
        <PaymentModal order={order} onClose={() => setShowPaymentModal(false)} />
      )}
      
      {showDetailsModal && (
        <OrderDetailsModal order={order} onClose={() => setShowDetailsModal(false)} />
      )}

      {showEditModal && (
        <EditDraftModal
          order={order}
          menus={menus}
          toppings={toppings}
          categories={categories}
          onClose={() => setShowEditModal(false)}
        />
      )}
    </>
  )
}
