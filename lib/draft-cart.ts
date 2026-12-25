export interface CartTopping {
  name: string
  price: number
  quantity?: number | null
  usageUnit?: string | null
  stockUnit?: string | null
  conversionValue?: number | null
}

export interface DraftCartLine {
  key: string
  menuId: string
  menuName: string
  quantity: number
  price: number
  taxIncluded: boolean
  notes: string
  discountAmount: number
  seat: number
  additionals: any[]
  [key: string]: any
}

function additionalKeyName(a: { name: string; quantity?: number | null }): string {
  const qty = Number(a.quantity) || 1
  return qty > 1 ? `${a.name}x${qty}` : a.name
}

/** Identitas baris keranjang: menu, seat, dan daftar tambahan (tanpa memperhatikan urutan). */
export function draftLineKey(
  menuId: string,
  seat: number,
  additionals: Array<{ name: string; quantity?: number | null }> = []
): string {
  return `${menuId}::${seat || 1}::${additionals.map(additionalKeyName).sort().join("|")}`
}

export function buildCartAdditionals(chosen: CartTopping[]): any[] {
  return chosen.map((t) => {
    const qty = Number(t.quantity) || 1
    return {
      name: t.name,
      price: t.price * qty,
      unitPrice: t.price,
      quantity: qty,
      usageUnit: t.usageUnit,
      stockUnit: t.stockUnit,
      conversionValue: t.conversionValue,
    }
  })
}

export function cartFromOrderItems(
  items: any[] | null | undefined,
  toppings: Array<CartTopping & { name: string; price: number }> = []
): DraftCartLine[] {
  const optionByName = new Map(toppings.map((t) => [t.name, t]))
  const used = new Map<string, number>()
  return (items || []).map((item: any) => {
    const additionals = (item.additionals || []).map((a: any) => {
      if (a.quantity != null) return a
      // Pesanan lama bisa kehilangan quantity; pulihkan dari price / harga satuan opsi.
      const option = optionByName.get(a.name)
      if (!option || !(option.price > 0) || !(a.price > option.price)) return a
      const ratio = a.price / option.price
      const qty = Math.round(ratio)
      if (qty < 2 || Math.abs(ratio - qty) > 0.001) return a
      return {
        ...a,
        quantity: qty,
        unitPrice: option.price,
        usageUnit: a.usageUnit ?? option.usageUnit,
        stockUnit: a.stockUnit ?? option.stockUnit,
        conversionValue: a.conversionValue ?? option.conversionValue,
      }
    })
    const base = draftLineKey(item.menuId, item.seat || 1, additionals)
    const seen = (used.get(base) || 0) + 1
    used.set(base, seen)
    return {
      key: seen === 1 ? base : `${base}#${seen}`,
      menuId: item.menuId,
      menuName: item.menuName,
      quantity: item.quantity,
      price: item.price,
      taxIncluded: item.taxIncluded ?? false,
      notes: item.notes || "",
      discountAmount: item.discountAmount || 0,
      seat: item.seat || 1,
      additionals,
    }
  })
}

function uniqueLineKey(cart: DraftCartLine[], base: string): string {
  const taken = new Set(cart.map((i) => i.key))
  if (!taken.has(base)) return base
  let n = 2
  while (taken.has(`${base}#${n}`)) n++
  return `${base}#${n}`
}

export function addLineToCart(
  cart: DraftCartLine[],
  menu: { _id: string; name: string; price: number; taxIncluded?: boolean },
  seat: number,
  chosen: CartTopping[]
): DraftCartLine[] {
  const additionals = buildCartAdditionals(chosen)
  const base = draftLineKey(menu._id, seat, additionals)
  return [
    ...cart,
    {
      key: uniqueLineKey(cart, base),
      menuId: menu._id,
      menuName: menu.name,
      quantity: 1,
      price: menu.price,
      taxIncluded: menu.taxIncluded ?? false,
      notes: "",
      discountAmount: 0,
      seat,
      additionals,
    },
  ]
}

/**
 * Ganti tambahan pada satu baris keranjang. Baris tetap satu dan tidak digabung
 * dengan baris lain yang kebetulan punya tambahan sama.
 */
export function applyAdditionalEditToCart(
  cart: DraftCartLine[],
  key: string,
  chosen: CartTopping[]
): DraftCartLine[] {
  if (!cart.some((i) => i.key === key)) return cart
  const additionals = buildCartAdditionals(chosen)
  return cart.map((i) => (i.key === key ? { ...i, additionals } : i))
}
