export interface PricingItem {
  price: number
  quantity: number
  discountAmount?: number
  additionals?: { price: number }[]
  taxIncluded?: boolean
}

export interface TaxRate {
  name: string
  percentage: number
}

export interface ServiceRate {
  name: string
  percentage: number
}

export interface ChargeLine {
  name: string
  percentage: number
  amount: number
}

export interface Totals {
  baseSubtotal: number
  exclusiveSubtotal: number
  inclusiveSubtotal: number
  serviceCharges: ChargeLine[]
  taxes: ChargeLine[]
  totalDiscountAmount: number
  grandTotal: number
}

export interface ComputeTotalsInput {
  items: PricingItem[]
  taxes: TaxRate[]
  serviceCharges?: ServiceRate[]
  itemDiscountTotal?: number
  promoDiscount?: number
}

const round = (value: number) => Math.round(value)

/**
 * Hitung subtotal, service charge, pajak, dan total.
 *
 * Aturan:
 * - Harga item `taxIncluded` sudah mengandung pajak, jadi porsi pajaknya
 *   diekstrak (tidak ditambahkan lagi ke total).
 * - Porsi item tanpa `taxIncluded` dikenai pajak tambahan.
 * - Service charge ditambahkan ke total dan ikut menjadi dasar pajak tambahan.
 */
export function computeTotals(input: ComputeTotalsInput): Totals {
  const { items, taxes, serviceCharges = [], promoDiscount = 0 } = input

  let exclusiveSubtotal = 0
  let inclusiveSubtotal = 0
  let itemDiscountTotal = 0

  for (const item of items) {
    const additionalsTotal = (item.additionals || []).reduce((sum, add) => sum + (add.price || 0), 0)
    const net = (item.price + additionalsTotal) * item.quantity - (item.discountAmount || 0)
    itemDiscountTotal += item.discountAmount || 0
    if (item.taxIncluded) inclusiveSubtotal += net
    else exclusiveSubtotal += net
  }

  const baseSubtotal = exclusiveSubtotal + inclusiveSubtotal
  const afterPromo = Math.max(0, baseSubtotal - promoDiscount)
  const ratio = baseSubtotal > 0 ? afterPromo / baseSubtotal : 0
  const exclusiveAfterPromo = exclusiveSubtotal * ratio
  const inclusiveAfterPromo = inclusiveSubtotal * ratio

  const serviceLines: ChargeLine[] = serviceCharges.map((charge) => ({
    name: charge.name,
    percentage: charge.percentage,
    amount: round(afterPromo * (charge.percentage / 100)),
  }))

  const serviceTotal = serviceLines.reduce((sum, line) => sum + line.amount, 0)

  // Service charge ditambahkan, jadi masuk ke dasar pajak yang tidak inklusif.
  const taxableExclusive = exclusiveAfterPromo + serviceTotal
  let remainingInclusive = inclusiveAfterPromo
  const taxLines: ChargeLine[] = []
  let addedTaxTotal = 0

  for (const tax of taxes) {
    const pct = tax.percentage
    const added = round(taxableExclusive * (pct / 100))
    // Ekstraksi pajak dari harga yang sudah termasuk pajak (berurutan untuk multi-pajak).
    const extracted = pct > 0 ? round(remainingInclusive - remainingInclusive * (100 / (100 + pct))) : 0
    remainingInclusive -= extracted
    addedTaxTotal += added
    taxLines.push({ name: tax.name, percentage: pct, amount: added + Math.max(0, extracted) })
  }

  const totalDiscount = Math.min(baseSubtotal, itemDiscountTotal + promoDiscount)
  const grandTotal = afterPromo + serviceTotal + addedTaxTotal

  return {
    baseSubtotal: round(baseSubtotal),
    exclusiveSubtotal: round(exclusiveSubtotal),
    inclusiveSubtotal: round(inclusiveSubtotal),
    serviceCharges: serviceLines,
    taxes: taxLines,
    totalDiscountAmount: round(totalDiscount),
    grandTotal: round(grandTotal),
  }
}

/** Sisa tagihan yang belum dibayar (rupiah). */
export function outstandingAmount(totalAmount: number, payments: { amount?: number }[]): number {
  const paid = payments.reduce((sum, p) => sum + (p.amount || 0), 0)
  return Math.max(0, round(totalAmount - paid))
}
