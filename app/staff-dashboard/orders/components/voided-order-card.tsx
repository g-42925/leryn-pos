"use client"

import { Clock, ReceiptText, Hash, AlertTriangle, ArrowUpRight, Trash2 } from "lucide-react"

export function VoidedOrderCard({ order }: { order: any }) {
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

  const voidedItems = order.voidedItems || []

  return (
    <div className="bg-white rounded-3xl p-5 shadow-sm ring-1 ring-gray-100 hover:shadow-lg transition-all flex flex-col gap-4 group">
      <div className="flex justify-between items-start border-b border-gray-100 pb-4">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-red-500 shadow-sm" />
            <span className="font-bold text-gray-900 text-lg">
              Pesanan Dibatalkan
            </span>
          </div>
          <div className="text-gray-500 text-sm font-medium flex items-center gap-1.5 flex-wrap">
            <Hash size={14} /> {order.orderNumber ? order.orderNumber : order._id.slice(-6).toUpperCase()}
            <span className="text-gray-300">•</span>
            <Clock size={14} /> {formatDate(order.createdAt)}
          </div>
        </div>
      </div>

      <div className="flex-1">
        <div className="flex items-center gap-2 text-sm font-semibold text-gray-400 mb-2">
          <ReceiptText size={16} /> <span className="uppercase tracking-wider text-xs">Item Batal</span>
        </div>
        <ul className="space-y-4">
          {voidedItems.slice(0, 3).map((item: any, idx: number) => {
            const isWaste = item.inventoryAction === "waste"
            const isReturn = item.inventoryAction === "return"
            return (
              <li key={idx} className="flex flex-col gap-1.5 text-sm">
                <div className="flex justify-between items-start">
                  <div className="flex gap-2">
                    <span className="font-bold text-red-600 bg-red-50 px-1.5 rounded-md h-fit">{item.quantity}x</span>
                    <span className="font-medium text-gray-700 leading-tight">
                      {item.menuName}
                    </span>
                  </div>
                  <span className="font-semibold text-gray-500 line-through opacity-70">
                    {formatRupiah(item.price * item.quantity)}
                  </span>
                </div>
                
                {/* Inventory Action Badge */}
                <div className="ml-8">
                  {isWaste ? (
                    <span className="inline-flex items-center gap-1 text-[10px] uppercase font-bold text-orange-600 bg-orange-50 border border-orange-100 px-2 py-0.5 rounded-md">
                      <Trash2 size={10} /> Dibuang (Waste)
                    </span>
                  ) : isReturn ? (
                    <span className="inline-flex items-center gap-1 text-[10px] uppercase font-bold text-teal-600 bg-teal-50 border border-teal-100 px-2 py-0.5 rounded-md">
                      <ArrowUpRight size={10} /> Kembali ke Stok
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[10px] uppercase font-bold text-gray-500 bg-gray-50 border border-gray-200 px-2 py-0.5 rounded-md">
                      Tanpa Aksi Stok
                    </span>
                  )}
                </div>
                
                {/* Void Reason */}
                {item.voidReason && (
                  <div className="ml-8 text-xs text-red-600/80 italic flex gap-1 font-medium">
                    <span>Alasan:</span> {item.voidReason}
                  </div>
                )}
              </li>
            )
          })}
          {voidedItems.length > 3 && (
            <li className="text-xs text-gray-400 font-medium italic mt-2 ml-8">
              + {voidedItems.length - 3} item lainnya
            </li>
          )}
        </ul>
      </div>

      <div className="pt-4 border-t border-gray-100 flex items-center justify-center mt-2">
        <div className="w-full py-2 bg-red-50 text-red-600 rounded-xl font-bold flex items-center justify-center text-sm gap-2">
          <AlertTriangle size={16} />
          Batal oleh Kasir
        </div>
      </div>
    </div>
  )
}
