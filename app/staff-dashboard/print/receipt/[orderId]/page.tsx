import { getOrderByIdAction } from "@/app/actions/staff-orders"
import { notFound } from "next/navigation"
import { ClientPrintAction } from "../../kitchen/[orderId]/ClientPrintAction"
import { additionalQuantityLabel } from "@/lib/quantity-format"

export const dynamic = "force-dynamic"

const rupiah = (value: number) =>
  `Rp ${Math.round(Number(value) || 0).toLocaleString("id-ID")}`

export default async function ReceiptPage({
  params,
}: {
  params: Promise<{ orderId: string }>
}) {
  const { orderId } = await params
  const res = await getOrderByIdAction(orderId)
  if (!res.success || !res.data) return notFound()

  const order: any = res.data
  const items = (order.items || []).filter((item: any) => item.status !== "voided")
  const payments = order.payments || []
  const taxes = order.taxes || []
  const serviceCharges = order.serviceCharges || []
  const subtotal = Number(order.subtotal) || 0
  const discount = Number(order.totalDiscountAmount) || 0
  const total = Number(order.totalAmount) || 0
  const paid = payments.reduce((acc: number, p: any) => acc + (Number(p.amount) || 0), 0)
  const cashTendered = payments.reduce((acc: number, p: any) => acc + (Number(p.cashTendered) || 0), 0)

  const formatDate = (value?: string) =>
    value
      ? new Date(value).toLocaleString("id-ID", {
          day: "2-digit",
          month: "2-digit",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        })
      : "-"

  return (
    <>
      <ClientPrintAction />
      <div className="w-[58mm] mx-auto p-1 font-mono text-black text-xs leading-tight print-container bg-white min-h-screen">
        <style dangerouslySetInnerHTML={{
          __html: `
            @media print {
              @page { margin: 0; size: 58mm auto; }
              body { margin: 0; padding: 0; background-color: white; }
              body > *:not(.print-container) { display: none !important; }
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

        <div className="text-center">
          <p className="font-bold text-sm">Leryn POS</p>
          <p>{order.branchId?.name || ""}</p>
          <p className="text-[10px]">{formatDate(order.createdAt)}</p>
          <p className="text-[10px]">No. {String(order._id).slice(-6).toUpperCase()}</p>
        </div>

        <div className="border-t border-dashed border-black my-1" />

        <p className="text-[10px]">
          {order.orderType === "take-away" ? "Take Away" : `Dine In · ${order.tableName || "-"}`}
          {order.staffName ? ` · ${order.staffName}` : ""}
        </p>

        <div className="border-t border-dashed border-black my-1" />

        {items.map((item: any, idx: number) => {
          const additionals = (item.additionals || []).reduce((a: number, x: any) => a + (Number(x.price) || 0), 0)
          const lineUnit = (Number(item.price) || 0) + additionals - (Number(item.discountAmount) || 0)
          return (
            <div key={idx} className="mb-1">
              <p className="font-semibold">{item.menuName}</p>
              <div className="flex justify-between">
                <span>{item.quantity} x {rupiah(lineUnit)}</span>
                <span>{rupiah(lineUnit * item.quantity)}</span>
              </div>
              {(item.additionals || []).map((ad: any, i: number) => (
                <p key={i} className="pl-2 text-[10px]">+ {ad.name}{additionalQuantityLabel(ad) ? ` ${additionalQuantityLabel(ad)}` : ""} ({rupiah(ad.price)})</p>
              ))}
              {item.notes && <p className="pl-2 text-[10px] italic">Catatan: {item.notes}</p>}
            </div>
          )
        })}

        <div className="border-t border-dashed border-black my-1" />

        <div className="flex justify-between"><span>Subtotal</span><span>{rupiah(subtotal)}</span></div>
        {discount > 0 && (
          <div className="flex justify-between"><span>Diskon</span><span>-{rupiah(discount)}</span></div>
        )}
        {serviceCharges.map((sc: any, i: number) => (
          <div key={`sc-${i}`} className="flex justify-between">
            <span>{sc.name}</span><span>{rupiah(sc.amount)}</span>
          </div>
        ))}
        {taxes.map((tax: any, i: number) => (
          <div key={`tax-${i}`} className="flex justify-between">
            <span>{tax.name}</span><span>{rupiah(tax.amount)}</span>
          </div>
        ))}

        <div className="border-t border-dashed border-black my-1" />

        <div className="flex justify-between font-bold text-sm">
          <span>TOTAL</span><span>{rupiah(total)}</span>
        </div>

        <div className="mt-1">
          {payments.map((p: any, i: number) => (
            <div key={i} className="flex justify-between">
              <span className="capitalize">{p.method}</span><span>{rupiah(p.amount)}</span>
            </div>
          ))}
          {paid > 0 && paid < total && (
            <div className="flex justify-between"><span>Sisa tagihan</span><span>{rupiah(total - paid)}</span></div>
          )}
          {cashTendered > 0 && (
            <div className="flex justify-between">
              <span>Kembalian</span><span>{rupiah(cashTendered - paid)}</span>
            </div>
          )}
        </div>

        <div className="border-t border-dashed border-black my-1" />
        <p className="text-center text-[10px]">Terima kasih atas kunjungan Anda</p>
      </div>
    </>
  )
}
