import net from "node:net"
import Printer from "@/model/printer"
import {
  buildEscPos,
  renderKitchenTicket,
  renderReceipt,
  stationForItem,
  type Station,
} from "@/lib/escpos"

export interface PrinterTarget {
  name: string
  host: string
  port: number
}

/** Kirim byte ESC/POS ke printer jaringan (port 9100 default). */
export function sendToPrinter(
  target: PrinterTarget,
  bytes: Uint8Array,
  timeoutMs = 4000
): Promise<void> {
  return new Promise((resolve, reject) => {
    const socket = new net.Socket()
    let settled = false

    const finish = (err?: Error) => {
      if (settled) return
      settled = true
      socket.destroy()
      err ? reject(err) : resolve()
    }

    socket.setTimeout(timeoutMs)
    socket.once("timeout", () => finish(new Error(`Printer ${target.name} tidak merespons`)))
    socket.once("error", (err) => finish(err))
    socket.connect(target.port, target.host, () => {
      socket.write(Buffer.from(bytes), (err) => finish(err ?? undefined))
    })
  })
}

/**
 * Cetak tiket order. Tiket dapur/bar dipisah per stasiun berdasarkan item.
 * Return ringkasan per printer supaya UI bisa menampilkan kegagalan.
 */
export async function printOrderTickets(params: {
  order: any
  accountId: string
  branchId: string
  branchName?: string
  stations?: Station[]
  includeReceipt?: boolean
  paymentMethod?: string
}): Promise<{ sent: { printer: string; station: string }[]; errors: string[] }> {
  const { order, accountId, branchId } = params
  const stations: Station[] = params.stations ?? ["kitchen", "bar", "receipt"]

  const printers = await Printer.find({ accountId, branchId, enabled: true }).lean<any[]>()
  if (printers.length === 0) return { sent: [], errors: ["Belum ada printer aktif."] }

  const items = (order.items || []).map((item: any) => ({
    menuName: item.menuName,
    quantity: item.quantity,
    notes: item.notes,
    station: stationForItem(item.menuName, item.categoryName, item.station),
  }))

  const sent: { printer: string; station: string }[] = []
  const errors: string[] = []

  for (const printer of printers) {
    if (!stations.includes(printer.station)) continue

    let bytes: Uint8Array
    if (printer.station === "receipt") {
      const taxTotal = (order.taxes || []).reduce((s: number, t: any) => s + (t.amount || 0), 0)
      const serviceTotal = (order.serviceCharges || []).reduce((s: number, c: any) => s + (c.amount || 0), 0)
      bytes = buildEscPos(
        renderReceipt(
          {
            orderNumber: order.orderNumber,
            tableName: order.tableName,
            customerName: order.customerName,
            createdAt: order.createdAt,
            items,
            subtotal: order.subtotal || 0,
            totalDiscountAmount: order.totalDiscountAmount || 0,
            taxTotal,
            serviceTotal,
            totalAmount: order.totalAmount || 0,
            paymentMethod: params.paymentMethod,
          },
          params.branchName || ""
        )
      )
    } else {
      const stationItems = items.filter((i: any) => i.station === printer.station)
      if (stationItems.length === 0) continue
      bytes = buildEscPos(
        renderKitchenTicket(
          {
            orderNumber: order.orderNumber,
            tableName: order.tableName,
            customerName: order.customerName,
            notes: order.notes,
            createdAt: order.createdAt,
            items: stationItems,
          },
          printer.station === "bar" ? "BAR" : "DAPUR"
        )
      )
    }

    try {
      await sendToPrinter(printer, bytes)
      sent.push({ printer: printer.name, station: printer.station })
    } catch (err) {
      errors.push(`${printer.name}: ${(err as Error).message}`)
    }
  }

  return { sent, errors }
}
