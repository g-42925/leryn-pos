export interface PricingItem {
  price: number
  quantity: number
  discountAmount?: number
  additionals?: { price: number }[]
  taxIncluded?: boolean
  /**
   * Pajak yang berlaku untuk item ini. Jika tidak diisi, item memakai
   * daftar pajak global pada input.taxes (perilaku lama).
   */
  taxes?: TaxRate[]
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
  /** Total pajak pada baris ini: bagian yang ditambahkan + bagian yang sudah termasuk harga. */
  amount: number
  /**
   * Porsi `amount` yang diekstrak dari harga item `taxIncluded` (tidak menambah
   * total). Dipakai tampilan untuk membedakan pajak yang benar-benar ditagihkan.
   */
  included?: number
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
 * - Item dapat membawa daftar pajaknya sendiri (`item.taxes`); item tanpa
 *   daftar pajak memakai pajak global. Item dikelompokkan per set pajak,
 *   dan service charge dibagi proporsional antar kelompok.
 */
export function computeTotals(input: ComputeTotalsInput): Totals {
  const { items, taxes, serviceCharges = [], promoDiscount = 0 } = input

  interface TaxGroup {
    taxes: TaxRate[]
    exclusive: number
    inclusive: number
  }

  const groups = new Map<string, TaxGroup>()
  let baseSubtotal = 0
  let itemDiscountTotal = 0

  for (const item of items) {
    const additionalsTotal = (item.additionals || []).reduce((sum, add) => sum + (add.price || 0), 0)
    const net = (item.price + additionalsTotal) * item.quantity - (item.discountAmount || 0)
    itemDiscountTotal += item.discountAmount || 0
    baseSubtotal += net

    const itemTaxes = item.taxes ?? taxes
    const key = itemTaxes.map((t) => `${t.name}|${t.percentage}`).join("||") || "__none__"
    let group = groups.get(key)
    if (!group) {
      group = { taxes: itemTaxes, exclusive: 0, inclusive: 0 }
      groups.set(key, group)
    }
    if (item.taxIncluded) group.inclusive += net
    else group.exclusive += net
  }

  const afterPromo = Math.max(0, baseSubtotal - promoDiscount)
  const ratio = baseSubtotal > 0 ? afterPromo / baseSubtotal : 0

  const serviceLines: ChargeLine[] = serviceCharges.map((charge) => ({
    name: charge.name,
    percentage: charge.percentage,
    amount: round(afterPromo * (charge.percentage / 100)),
  }))

  const serviceTotal = serviceLines.reduce((sum, line) => sum + line.amount, 0)

  // Service charge ditambahkan, jadi masuk ke dasar pajak yang tidak inklusif.
  // Dibagi proporsional ke setiap kelompok pajak sesuai porsinya.
  const taxLines: ChargeLine[] = []
  const taxIndexByName = new Map<string, number>()
  let addedTaxTotal = 0

  for (const group of groups.values()) {
    const groupTotal = group.exclusive + group.inclusive
    const share = baseSubtotal > 0 ? (groupTotal * ratio) / baseSubtotal : 0
    const taxableExclusive = group.exclusive * ratio + serviceTotal * share
    let remainingInclusive = group.inclusive * ratio

    for (const tax of group.taxes) {
      const pct = tax.percentage
      const added = round(taxableExclusive * (pct / 100))
      // Ekstraksi pajak dari harga yang sudah termasuk pajak (berurutan untuk multi-pajak).
      const extracted =
        pct > 0 ? Math.max(0, round(remainingInclusive - remainingInclusive * (100 / (100 + pct)))) : 0
      remainingInclusive -= extracted
      addedTaxTotal += added

      const lineKey = `${tax.name}|${pct}`
      const existingIndex = taxIndexByName.get(lineKey)
      if (existingIndex !== undefined) {
        taxLines[existingIndex].amount += added + extracted
        taxLines[existingIndex].included = (taxLines[existingIndex].included || 0) + extracted
      } else {
        taxIndexByName.set(lineKey, taxLines.length)
        taxLines.push({ name: tax.name, percentage: pct, amount: added + extracted, included: extracted })
      }
    }
  }

  const exclusiveSubtotal = [...groups.values()].reduce((sum, g) => sum + g.exclusive, 0)
  const inclusiveSubtotal = [...groups.values()].reduce((sum, g) => sum + g.inclusive, 0)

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
