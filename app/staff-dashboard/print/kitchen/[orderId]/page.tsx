import { getOrderByIdAction } from "@/app/actions/staff-orders"
import { connectToDatabase } from "@/lib/mongodb"
import OfflineRelay from "@/model/offline-relay"
import { notFound } from "next/navigation"
import { ClientPrintAction } from "./ClientPrintAction"
import { additionalQuantityLabel } from "@/lib/quantity-format"

export const dynamic = "force-dynamic"

export default async function KitchenTicketPage({
  params,
}: {
  params: Promise<{ orderId: string }>
}) {
  const { orderId } = await params
  
  let order: any = null

  if (orderId.startsWith("offline-")) {
    await connectToDatabase()
    const relay = await OfflineRelay.findOne({ clientOrderId: orderId }).lean<any>()
    if (relay?.payload) order = relay.payload
  }

  if (!order) {
    const res = await getOrderByIdAction(orderId)
    if (res.success && res.data) {
      order = res.data
    }
  }

  if (!order) {
    return notFound()
  }

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleString("id-ID", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    })
  }

  // Menentukan warna dan tampilan berdasarkan status item jika diperlukan (KDS context)
  // Untuk tiket dapur cetak fisik, semua yang ada di dalam order di-print,
  // tapi idealnya kita hanya mencetak item yang statusnya tidak dibatalkan.
  const printItems = order.items.filter((item: any) => item.status !== "voided")

  return (
    <>
      <ClientPrintAction />
      {/* 
        Container dengan maksimal lebar 58mm (sekitar 219px pada 96 DPI).
        Gunakan font monospace agar spasi rapi, teks tidak terpotong.
      */}
      <div className="w-[58mm] mx-auto p-1 font-mono text-black text-xs leading-tight print-container bg-white min-h-screen">
        <style dangerouslySetInnerHTML={{
          __html: `
            @media print {
              @page {
                margin: 0;
                size: 58mm auto;
              }
              body {
                margin: 0;
                padding: 0;
                background-color: white;
              }
              body > *:not(.print-container) {
                display: none !important;
              }
              .print-container {
                display: block !important;
                width: 100% !important;
                margin: 0 !important;
                padding: 2mm !important;
                box-sizing: border-box !important;
              }
            }
          `
        }} />
        
        {/* Header Struk Dapur */}
        <div className="text-center mb-4 border-b-2 border-black pb-2 border-dashed">
          <h1 className="text-sm font-bold uppercase tracking-widest mb-1">TIKET DAPUR</h1>
          <h2 className="text-xl font-black mb-1">Meja: {order.tableName || "-"}</h2>
          <p className="text-[10px]">Order: #{order.orderNumber ? order.orderNumber : order._id.slice(-6).toUpperCase()}</p>
          <p className="text-[10px]">{formatDate(order.createdAt)}</p>
        </div>

        {/* Daftar Pesanan */}
        <div className="mb-4">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-black text-[10px]">
                <th className="pb-1 w-8">Qty</th>
                <th className="pb-1">Item</th>
              </tr>
            </thead>
            <tbody>
              {printItems.map((item: any, idx: number) => (
                <tr key={idx} className="border-b border-gray-300 align-top">
                  <td className="py-2 font-bold text-sm">{item.quantity}x</td>
                  <td className="py-2">
                    <p className="font-bold text-sm uppercase leading-tight">{item.menuName}</p>
                    
                    {/* Additionals / Toppings */}
                    {item.additionals && item.additionals.length > 0 && (
                      <p className="text-[10px] mt-0.5 leading-tight">
                        + {item.additionals.map((a: any) => [a.name, additionalQuantityLabel(a)].filter(Boolean).join(" ")).join(", ")}
                      </p>
                    )}
                    
                    {/* Notes */}
                    {item.notes && (
                      <p className="text-[10px] italic mt-1 pb-1 uppercase border-l-2 border-black pl-1 leading-tight">
                        Catatan: {item.notes}
                      </p>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Footer */}
        <div className="text-center pt-2 border-t-2 border-black border-dashed">
          <p className="text-[10px] uppercase">*** END OF TICKET ***</p>
        </div>
      </div>
    </>
  )
}
