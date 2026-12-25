import { connectToDatabase } from "@/lib/mongodb"
import Menu from "@/model/menu"
import { menuAllowsOrderType, allowedOrderTypesLabel } from "@/lib/menu-order-types"
import { loadAdditionalOptions } from "@/lib/additional-options"
import { formatQuantity } from "@/lib/quantity-format"
import Tax from "@/model/tax"
import OrderSettings from "@/model/order-settings"
import Promotion from "@/model/promotion"
import { computeTotals, type ChargeLine } from "@/lib/pricing"

/**
 * Harga & total pesanan selalu dihitung di server dari master menu.
 * Payload klien hanya menentukan *apa yang dipesan* (menuId, qty, seat,
 * tambahan, catatan), tidak pernah menentukan harga atau total.
 */

export interface RawOrderItemInput {
  menuId: string
  quantity: number
  seat?: number
  notes?: string
  additionals?: { name: string; quantity?: number }[]
  status?: string
}

export interface PricedItem {
  menuId: string
  menuName: string
  seat: number
  quantity: number
  paidQuantity: number
  price: number
  notes: string
  discountAmount: number
  additionals: {
    name: string
    price: number
    unitPrice: number
    quantity: number
    usageUnit?: string
    stockUnit?: string
    conversionValue?: number
  }[]
  status: string
  kitchenStation: string
  taxIncluded: boolean
  /** Pajak yang berlaku untuk item ini (di-resolve dari menu.taxIds di server). */
  taxes: { name: string; percentage: number }[]
}

export interface PricedOrder {
  items: PricedItem[]
  subtotal: number
  totalDiscountAmount: number
  taxes: ChargeLine[]
  serviceCharges: ChargeLine[]
  totalAmount: number
  appliedPromotions: {
    promotionId: string
    name: string
    type: "percentage" | "fixed_amount"
    value: number
    amountDeducted: number
  }[]
}

const MAX_QTY_PER_LINE = 999

function sanitizeQuantity(value: unknown): number {
  const qty = Math.floor(Number(value))
  if (!Number.isFinite(qty) || qty < 1) throw new Error("Jumlah item tidak valid.")
  if (qty > MAX_QTY_PER_LINE) throw new Error(`Jumlah item maksimal ${MAX_QTY_PER_LINE} per baris.`)
  return qty
}

export async function priceOrderInput(params: {
  accountId: string
  branchId: string
  items: RawOrderItemInput[]
  orderType?: "dine-in" | "take-away"
  // Diskon manual per baris (menuId + seat), divalidasi terhadap harga asli.
  itemDiscounts?: { menuId: string; seat: number; discountAmount: number }[]
  promoId?: string
}): Promise<PricedOrder> {
  await connectToDatabase()

  const { accountId, branchId } = params
  if (!Array.isArray(params.items) || params.items.length === 0) {
    throw new Error("Pesanan harus berisi minimal satu item.")
  }
  if (params.items.length > 200) {
    throw new Error("Terlalu banyak baris item dalam satu pesanan.")
  }

  const menuIds = [...new Set(params.items.map((i) => String(i.menuId)))]
  const menus = await Menu.find({ _id: { $in: menuIds }, accountId, branchId }).lean()
  const menuMap = new Map(menus.map((m: any) => [String(m._id), m]))

  const additionalOptions = await loadAdditionalOptions(accountId, branchId)
  const additionalPriceByName = new Map<string, number>()
  const additionalOptionByName = new Map(additionalOptions.map((add) => [add.name, add]))
  for (const add of additionalOptions) {
    additionalPriceByName.set(add.name, add.price)
  }

  const dbTaxes = await Tax.find({ accountId }).lean()
  const allTaxes = dbTaxes.map((tax: any) => ({ name: tax.name, percentage: tax.percentage }))

  // Pajak per menu:
  // - Menu taxIncluded: harga sudah termasuk pajak, tidak ada pajak yang
  //   dikenakan/ditampilkan lagi (total hanya bertambah biaya layanan).
  // - Menu biasa: taxIds tidak ada/null = semua pajak akun (perilaku lama),
  //   array kosong = tanpa pajak, array berisi id = hanya pajak terpilih.
  const menuTaxCache = new Map<string, { name: string; percentage: number }[]>()
  const resolveMenuTaxes = (menu: any) => {
    const key = String(menu._id)
    const cached = menuTaxCache.get(key)
    if (cached) return cached
    const taxIds: unknown = menu.taxIds
    let resolved: { name: string; percentage: number }[]
    if (menu.taxIncluded === true) {
      resolved = []
    } else if (taxIds === undefined || taxIds === null) {
      resolved = allTaxes
    } else if (Array.isArray(taxIds) && taxIds.length > 0) {
      const idSet = new Set(taxIds.map(String))
      resolved = dbTaxes
        .filter((t: any) => idSet.has(String(t._id)))
        .map((t: any) => ({ name: t.name, percentage: t.percentage }))
    } else {
      resolved = []
    }
    menuTaxCache.set(key, resolved)
    return resolved
  }

  const pricedItems: PricedItem[] = params.items.map((raw, index) => {
    const menu = menuMap.get(String(raw.menuId))
    if (!menu) {
      throw new Error(`Menu pada baris ${index + 1} tidak ditemukan di cabang ini.`)
    }
    if ((menu as any).isAvailable === false) {
      throw new Error(`Menu "${(menu as any).name}" sedang tidak tersedia.`)
    }
    if (!menuAllowsOrderType(menu, params.orderType)) {
      throw new Error(
        `Menu "${(menu as any).name}" hanya tersedia untuk ${allowedOrderTypesLabel((menu as any).allowedOrderTypes)}.`
      )
    }

    const quantity = sanitizeQuantity(raw.quantity)
    const seat = Math.max(1, Math.floor(Number(raw.seat) || 1))

    const additionals = (raw.additionals || []).map((add) => {
      const price = additionalPriceByName.get(add.name)
      if (price === undefined) {
        throw new Error(`Tambahan "${add.name}" untuk menu "${(menu as any).name}" tidak valid.`)
      }
      const rawQty = Math.floor(Number(add.quantity ?? 1))
      const addQty = Number.isFinite(rawQty) ? Math.min(99, Math.max(1, rawQty)) : 1
      const option = additionalOptionByName.get(add.name)
      return {
        name: add.name,
        price: price * addQty,
        unitPrice: price,
        quantity: addQty,
        ...(option
          ? {
              usageUnit: option.usageUnit,
              stockUnit: option.stockUnit,
              conversionValue: option.conversionValue,
            }
          : {}),
      }
    })

    return {
      menuId: String((menu as any)._id),
      menuName: (menu as any).name,
      seat,
      quantity,
      paidQuantity: 0,
      price: (menu as any).price,
      notes: String(raw.notes || "").slice(0, 500),
      discountAmount: 0,
      additionals,
      status: raw.status || "pending",
      kitchenStation: (menu as any).station === "bar" ? "bar" : "kitchen",
      taxIncluded: (menu as any).taxIncluded === true,
      taxes: resolveMenuTaxes(menu),
    }
  })

  // Diskon per baris: hanya boleh sebesar nilai baris itu sendiri.
  const additionalUsage = new Map<string, number>()
  for (const priced of pricedItems) {
    for (const add of priced.additionals) {
      const used = (additionalUsage.get(add.name) || 0) + add.quantity * priced.quantity
      additionalUsage.set(add.name, used)
      const option = additionalOptionByName.get(add.name)
      if (option && used > option.availableQty) {
        throw new Error(
          `Stok tambahan "${add.name}" tidak mencukupi (tersedia ${formatQuantity(option.availableQty, option)}).`
        )
      }
    }
  }

  for (const priced of pricedItems) {
    const requested = params.itemDiscounts?.find(
      (d) => d.menuId === priced.menuId && d.seat === priced.seat
    )
    if (!requested) continue
    const lineTotal =
      (priced.price + priced.additionals.reduce((sum, add) => sum + add.price, 0)) * priced.quantity
    priced.discountAmount = Math.max(0, Math.min(Math.round(Number(requested.discountAmount) || 0), lineTotal))
  }

  const settings: any = await OrderSettings.findOne({ accountId, branchId }).lean()
  const serviceCharges = (
    params.orderType === "take-away"
      ? settings?.takeAway?.serviceCharges || []
      : settings?.dineIn?.serviceCharges || []
  ).map((c: any) => ({ name: c.name, percentage: c.percentage }))

  const baseTotals = computeTotals({ items: pricedItems, taxes: [], serviceCharges: [] })

  let promoDiscount = 0
  const appliedPromotions: PricedOrder["appliedPromotions"] = []
  if (params.promoId) {
    const promo: any = await Promotion.findOne({
      _id: params.promoId,
      accountId,
      branchId,
      isActive: true,
    }).lean()
    if (!promo) throw new Error("Promosi tidak ditemukan atau tidak aktif.")
    const now = new Date()
    if (promo.startDate && new Date(promo.startDate) > now) throw new Error("Promosi belum berlaku.")
    if (promo.endDate && new Date(promo.endDate) < now) throw new Error("Promosi sudah berakhir.")
    if (baseTotals.baseSubtotal < (promo.minPurchaseAmount || 0)) {
      throw new Error("Belanja belum memenuhi syarat minimum promosi.")
    }
    if (promo.applyTo === "specific_items") {
      const eligible = new Set<string>((promo.eligibleItems || []).map(String))
      const eligibleSubtotal = pricedItems
        .filter((item) => eligible.has(item.menuId))
        .reduce((sum, item) => {
          const addTotal = item.additionals.reduce((a, x) => a + x.price, 0)
          return sum + (item.price + addTotal) * item.quantity - item.discountAmount
        }, 0)
      if (eligibleSubtotal <= 0) throw new Error("Tidak ada item yang memenuhi syarat promosi.")
      promoDiscount =
        promo.discountType === "percentage"
          ? eligibleSubtotal * (promo.discountValue / 100)
          : promo.discountValue
    } else {
      promoDiscount =
        promo.discountType === "percentage"
          ? baseTotals.baseSubtotal * (promo.discountValue / 100)
          : promo.discountValue
    }
    if (promo.maxDiscountAmount && promoDiscount > promo.maxDiscountAmount) {
      promoDiscount = promo.maxDiscountAmount
    }
    promoDiscount = Math.max(0, Math.min(Math.round(promoDiscount), baseTotals.baseSubtotal))
    appliedPromotions.push({
      promotionId: String(promo._id),
      name: promo.name,
      type: promo.discountType,
      value: promo.discountValue,
      amountDeducted: promoDiscount,
    })
  }

  const totals = computeTotals({
    items: pricedItems,
    taxes: allTaxes,
    serviceCharges,
    promoDiscount,
  })

  return {
    items: pricedItems,
    subtotal: totals.baseSubtotal,
    totalDiscountAmount: totals.totalDiscountAmount,
    taxes: totals.taxes,
    serviceCharges: totals.serviceCharges,
    totalAmount: totals.grandTotal,
    appliedPromotions,
  }
}

/** Hitung ulang item yang sudah ada di order (tanpa mengubah harga tersimpan). */
export function totalsForExistingItems(params: {
  items: any[]
  taxes: { name: string; percentage: number }[]
  serviceCharges: { name: string; percentage: number }[]
  promoDiscount?: number
}) {
  return computeTotals({
    items: params.items,
    taxes: params.taxes,
    serviceCharges: params.serviceCharges,
    promoDiscount: params.promoDiscount || 0,
  })
}
