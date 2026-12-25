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

export function cartFromOrderItems(items: any[] | null | undefined): DraftCartLine[] {
  const used = new Map<string, number>()
  return (items || []).map((item: any) => {
    const base = draftLineKey(item.menuId, item.seat || 1, item.additionals || [])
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
      additionals: item.additionals || [],
    }
  })
}

export function addLineToCart(
  cart: DraftCartLine[],
  menu: { _id: string; name: string; price: number; taxIncluded?: boolean },
  seat: number,
  chosen: CartTopping[]
): DraftCartLine[] {
  const additionals = buildCartAdditionals(chosen)
  const base = draftLineKey(menu._id, seat, additionals)
  const existing = cart.find((i) => draftLineKey(i.menuId, i.seat, i.additionals) === base)
  if (existing) {
    return cart.map((i) => (i.key === existing.key ? { ...i, quantity: i.quantity + 1 } : i))
  }
  return [
    ...cart,
    {
      key: base,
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
 * Ganti tambahan pada satu baris keranjang. Baris tetap satu (tidak menggandakan
 * item); bila hasilnya sama persis dengan baris lain, keduanya digabung.
 */
export function applyAdditionalEditToCart(
  cart: DraftCartLine[],
  key: string,
  chosen: CartTopping[]
): DraftCartLine[] {
  const line = cart.find((i) => i.key === key)
  if (!line) return cart
  const additionals = buildCartAdditionals(chosen)
  const newBase = draftLineKey(line.menuId, line.seat, additionals)
  const duplicate = cart.find(
    (i) => i.key !== key && draftLineKey(i.menuId, i.seat, i.additionals) === newBase
  )
  if (duplicate) {
    return cart
      .filter((i) => i.key !== key)
      .map((i) =>
        i.key === duplicate.key ? { ...i, quantity: i.quantity + line.quantity } : i
      )
  }
  return cart.map((i) => (i.key === key ? { ...i, additionals } : i))
}
