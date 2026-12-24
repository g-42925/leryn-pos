export interface QuantityUnitContext {
  stockUnit?: string | null
  usageUnit?: string | null
  conversionValue?: number | null
}

/**
 * Tampilkan jumlah dalam satuan pakai dengan satuan yang wajar:
 * bila nilainya sudah mencapai satu satuan stok (mis. 1000 G = 1 KG),
 * tampilkan dalam satuan stok; selain itu tetap dalam satuan pakai.
 */
export function formatQuantity(value: number, ctx: QuantityUnitContext = {}): string {
  const qty = Number(value)
  const safe = Number.isFinite(qty) && qty > 0 ? qty : 0
  const usageUnit = String(ctx.usageUnit || "").trim()
  const stockUnit = String(ctx.stockUnit || "").trim()
  const conversion = Number(ctx.conversionValue) || 1

  let shown = safe
  let unit = usageUnit || stockUnit
  if (
    stockUnit &&
    usageUnit &&
    stockUnit.toUpperCase() !== usageUnit.toUpperCase() &&
    conversion > 1 &&
    safe >= conversion
  ) {
    shown = safe / conversion
    unit = stockUnit
  }

  const formatted = shown.toLocaleString("id-ID", { maximumFractionDigits: 2 })
  return unit ? `${formatted} ${unit}` : formatted
}

export interface AdditionalQuantityContext extends QuantityUnitContext {
  quantity?: number | null
}

/**
 * Label jumlah untuk satu additional menu pada baris pesanan, mis. "200 G" atau "1,5 KG".
 * Pesanan lama tanpa info satuan tetap tampil seperti semula ("2x" atau kosong untuk 1).
 */
export function additionalQuantityLabel(add: AdditionalQuantityContext | null | undefined): string {
  const qty = Math.max(1, Math.floor(Number(add?.quantity) || 1))
  const hasUnit = Boolean(String(add?.usageUnit || "").trim() || String(add?.stockUnit || "").trim())
  if (!hasUnit) return qty > 1 ? `${qty}x` : ""
  return formatQuantity(qty, add ?? undefined)
}
