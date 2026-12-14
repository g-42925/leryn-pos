export const ESC = 0x1b
export const GS = 0x1d

export type TicketLine =
  | { type: "text"; text: string; bold?: boolean; align?: "left" | "center" | "right"; size?: "normal" | "double" }
  | { type: "separator" }
  | { type: "feed"; lines?: number }

/** Bungkus teks panjang ke lebar kertas (80mm ≈ 42 karakter, 58mm ≈ 32). */
export function wrapText(text: string, width = 42): string[] {
  const words = text.split(/\s+/).filter(Boolean)
  const lines: string[] = []
  let current = ""
  for (const word of words) {
    if (!current) {
      current = word.length > width ? word.slice(0, width) : word
      if (word.length > width) {
        let rest = word.slice(width)
        lines.push(current)
        current = ""
        while (rest.length > width) {
          lines.push(rest.slice(0, width))
          rest = rest.slice(width)
        }
        current = rest
      }
    } else if (`${current} ${word}`.length <= width) {
      current += ` ${word}`
    } else {
      lines.push(current)
      current = word
    }
  }
  if (current) lines.push(current)
  return lines
}

/** Baris dua kolom rata kiri-kanan, mis. "2x Nasi Goreng        25.000". */
export function twoColumn(left: string, right: string, width = 42): string {
  const rightLen = right.length
  const maxLeft = Math.max(1, width - rightLen - 1)
  const leftTrimmed = left.length > maxLeft ? left.slice(0, maxLeft - 1) + "…" : left
  const pad = Math.max(1, width - leftTrimmed.length - rightLen)
  return leftTrimmed + " ".repeat(pad) + right
}

function encodeAscii(text: string): number[] {
  const bytes: number[] = []
  for (const ch of text) {
    const code = ch.charCodeAt(0)
    bytes.push(code > 126 ? 0x3f : code) // non-ASCII → '?'
  }
  return bytes
}

/** Bangun perintah ESC/POS lengkap (Uint8Array) dari daftar baris tiket. */
export function buildEscPos(lines: TicketLine[]): Uint8Array {
  const out: number[] = [ESC, 0x40] // init printer
  for (const line of lines) {
    if (line.type === "feed") {
      for (let i = 0; i < (line.lines ?? 1); i++) out.push(0x0a)
      continue
    }
    if (line.type === "separator") {
      out.push(...encodeAscii("-".repeat(42)), 0x0a)
      continue
    }
    if (line.align === "center") out.push(ESC, 0x61, 0x01)
    else if (line.align === "right") out.push(ESC, 0x61, 0x02)
    else out.push(ESC, 0x61, 0x00)

    if (line.size === "double") out.push(GS, 0x21, 0x11)
    out.push(ESC, 0x45, line.bold ? 0x01 : 0x00)

    for (const wrapped of wrapText(line.text, line.size === "double" ? 21 : 42)) {
      out.push(...encodeAscii(wrapped), 0x0a)
    }

    if (line.size === "double") out.push(GS, 0x21, 0x00)
  }
  out.push(0x0a, 0x0a, 0x0a)
  out.push(GS, 0x56, 0x00) // potong kertas
  return new Uint8Array(out)
}

export interface TicketOrder {
  orderNumber: string
  tableName?: string
  orderType?: string
  customerName?: string
  notes?: string
  createdAt?: string | Date
  items: { menuName: string; quantity: number; notes?: string }[]
}

/** Teks struk dapur: item yang perlu dimasak. */
export function renderKitchenTicket(order: TicketOrder, stationLabel = "DAPUR"): TicketLine[] {
  const lines: TicketLine[] = [
    { type: "text", text: stationLabel, align: "center", bold: true, size: "double" },
    { type: "text", text: `#${order.orderNumber}`, align: "center", bold: true },
    { type: "text", text: `Meja: ${order.tableName || "-"}`, align: "left" },
  ]
  if (order.customerName) lines.push({ type: "text", text: `Nama: ${order.customerName}` })
  if (order.createdAt) {
    const d = new Date(order.createdAt)
    lines.push({ type: "text", text: d.toLocaleString("id-ID", { dateStyle: "short", timeStyle: "short" }) })
  }
  lines.push({ type: "separator" })
  for (const item of order.items) {
    lines.push({ type: "text", text: `${item.quantity}x ${item.menuName}`, bold: true })
    if (item.notes) lines.push({ type: "text", text: `  * ${item.notes}` })
  }
  lines.push({ type: "separator" })
  if (order.notes) {
    lines.push({ type: "text", text: `Catatan: ${order.notes}`, bold: true })
    lines.push({ type: "separator" })
  }
  lines.push({ type: "feed", lines: 1 })
  return lines
}

export interface ReceiptOrder extends TicketOrder {
  subtotal: number
  totalDiscountAmount?: number
  taxTotal?: number
  serviceTotal?: number
  totalAmount: number
  paymentMethod?: string
  cashTendered?: number
}

const money = (n: number) => Math.round(n).toLocaleString("id-ID")

/** Teks struk pelanggan lengkap dengan total. */
export function renderReceipt(order: ReceiptOrder, branchName = ""): TicketLine[] {
  const lines: TicketLine[] = [
    { type: "text", text: branchName || "STRUK", align: "center", bold: true },
    { type: "text", text: `Order #${order.orderNumber}`, align: "center" },
  ]
  if (order.tableName) lines.push({ type: "text", text: `Meja: ${order.tableName}`, align: "center" })
  lines.push({ type: "separator" })
  for (const item of order.items) {
    lines.push({ type: "text", text: twoColumn(`${item.quantity}x ${item.menuName}`, "") })
  }
  lines.push({ type: "separator" })
  lines.push({ type: "text", text: twoColumn("Subtotal", money(order.subtotal)) })
  if (order.totalDiscountAmount) lines.push({ type: "text", text: twoColumn("Diskon", `-${money(order.totalDiscountAmount)}`) })
  if (order.taxTotal) lines.push({ type: "text", text: twoColumn("Pajak", money(order.taxTotal)) })
  if (order.serviceTotal) lines.push({ type: "text", text: twoColumn("Service", money(order.serviceTotal)) })
  lines.push({ type: "text", text: twoColumn("TOTAL", money(order.totalAmount)), bold: true })
  if (order.paymentMethod) lines.push({ type: "text", text: twoColumn("Bayar", order.paymentMethod) })
  if (order.cashTendered) {
    lines.push({ type: "text", text: twoColumn("Tunai", money(order.cashTendered)) })
    lines.push({ type: "text", text: twoColumn("Kembali", money(Math.max(0, order.cashTendered - order.totalAmount))) })
  }
  lines.push({ type: "feed", lines: 1 })
  lines.push({ type: "text", text: "Terima kasih!", align: "center" })
  return lines
}

export type Station = "kitchen" | "bar" | "receipt"

const BAR_KEYWORDS = ["minum", "drink", "kopi", "coffee", "teh", "juice", "jus", "sirup", "mocktail", "bir", "beer", "wine", "es "]

/**
 * Tentukan stasiun cetak untuk sebuah item. Bar ditebak dari nama menu atau
 * kategori; sisanya masuk dapur. Item bertanda `station` eksplisit menang.
 */
export function stationForItem(menuName: string, categoryName?: string, explicit?: string): Station {
  if (explicit === "kitchen" || explicit === "bar" || explicit === "receipt") return explicit
  const haystack = `${menuName} ${categoryName || ""}`.toLowerCase()
  return BAR_KEYWORDS.some((kw) => haystack.includes(kw)) ? "bar" : "kitchen"
}
