"use server"

import { connectToDatabase } from "@/lib/mongodb"
import { getStaffSession, resolveBranchAccess } from "@/lib/auth"
import { allocateSeatPayments } from "@/lib/split-bill"
import Order from "@/model/order"
import Menu from "@/model/menu"
import Recipe from "@/model/recipe"
import { inventoryItem } from "@/model/inventory-item"
import PreparedStock from "@/model/prepared-stock"
import Table from "@/model/table"
import { deductStockAtomic, refreshMenuAvailability, restoreStockAtomic } from "@/lib/inventory"
import { priceOrderInput, totalsForExistingItems } from "@/lib/order-pricing"
import { refundMidtransTransaction } from "@/app/actions/midtrans"
import { assertCapability } from "@/lib/staff-permission"
import Shift from "@/model/shift"
import {
  additionalRequirementsFromItems,
  deductAdditionalRequirements,
  restoreAdditionalRequirements,
} from "@/lib/additional-options"

type ResolvedStock =
  | { kind: "inventory"; itemId: string; name: string }
  | { kind: "prepared"; stockId: string; name: string }

async function resolveRecipeIngredientStock(
  refId: string,
  accountId: string,
  branchId: string
): Promise<ResolvedStock | null> {
  const invById = await inventoryItem.findOne({ _id: refId, accountId }, { name: 1 }).lean()
  if (invById) return { kind: "inventory", itemId: refId, name: (invById as any).name }
  const invByPurchase = await inventoryItem.findOne({ purchaseItemId: refId, accountId, branchId }, { name: 1 }).lean()
  if (invByPurchase) return { kind: "inventory", itemId: String(invByPurchase._id), name: (invByPurchase as any).name }
  const prepared = await PreparedStock.findOne({ preparedIngredientId: refId, accountId, branchId }, { name: 1 }).lean()
  if (prepared) return { kind: "prepared", stockId: String(prepared._id), name: (prepared as any).name }
  return null
}

async function deductResolvedStock(stock: ResolvedStock, accountId: string, amount: number, source = "penjualan") {
  if (stock.kind === "inventory") {
    return deductStockAtomic({ itemId: stock.itemId, accountId, amount, source })
  }
  const updated = await PreparedStock.findOneAndUpdate(
    { _id: stock.stockId, accountId, usageQty: { $gte: amount } },
    { $inc: { usageQty: -amount } },
    { new: true }
  )
  if (!updated) return { success: false as const, message: "Stok tidak mencukupi" }
  const conversion = Number(updated.conversionValue) || 1
  await PreparedStock.updateOne(
    { _id: updated._id },
    { $set: { stockQty: (Number(updated.usageQty) || 0) / conversion } }
  )
  return { success: true as const }
}

async function restoreResolvedStock(stock: ResolvedStock, accountId: string, amount: number, source?: string) {
  if (stock.kind === "inventory") {
    return restoreStockAtomic({ itemId: stock.itemId, accountId, amount, source })
  }
  const updated = await PreparedStock.findOneAndUpdate(
    { _id: stock.stockId, accountId },
    { $inc: { usageQty: amount } },
    { new: true }
  )
  if (updated) {
    const conversion = Number(updated.conversionValue) || 1
    await PreparedStock.updateOne(
      { _id: updated._id },
      { $set: { stockQty: (Number(updated.usageQty) || 0) / conversion } }
    )
  }
  return { success: true as const }
}

async function getStaffContext() {
  const session = await getStaffSession()
  if (!session || !session.branchId) return null
  return { staffId: session.sub, branchId: session.branchId, accountId: session.accountId }
}

export async function getOrdersAction(accountId: string, branchId: string, status: string) {
  try {
    const scope = await resolveBranchAccess(accountId, branchId)
    if (!scope) return { success: false, message: "Sesi tidak valid untuk cabang ini.", data: [] }
    accountId = scope.accountId
    branchId = scope.branchId

    await connectToDatabase()

    // Support fetching active + partially_paid in one call
    const statusQuery =
      status === "active"
        ? { $in: ["active", "partially_paid"] }
        : status

    const orders = await Order.find({ accountId, branchId, status: statusQuery })
      .sort({ createdAt: -1 })
      .lean()

    return { success: true, data: JSON.parse(JSON.stringify(orders)) }
  } catch (error: any) {
    return { success: false, message: error.message, data: [] }
  }
}

export async function createDraftOrderAction(data: {
  accountId: string;
  branchId: string;
  staffId: string;
  tableId: string;
  tableName: string;
  tableAreaId: string;
  items: any[];
  subtotal: number;
  totalDiscountAmount: number;
  taxes: any[];
  appliedPromotions: any[];
  totalAmount: number;
  pax: number;
  orderType?: "dine-in" | "take-away";
  shiftId?: string; // Dikirim dari frontend (shift yang dipilih waitress di level halaman)
  clientOrderId?: string; // ID unik dari device offline, untuk deduplication
}) {
  try {
    const session = await getStaffContext()
    if (!session) return { success: false, message: "Sesi tidak valid." }
    const accountId = session.accountId
    const branchId = session.branchId
    const staffId = session.staffId

    await connectToDatabase()

    // ── Deduplication: jika clientOrderId dikirim dan sudah ada di DB, return existing order ──
    if (data.clientOrderId) {
      const existing = await Order.findOne({
        clientOrderId: data.clientOrderId,
        accountId,
        branchId,
      }).lean()
      if (existing) {
        return { success: true, data: JSON.parse(JSON.stringify(existing)), deduplicated: true }
      }
    }

    // Harga & total SELALU dihitung ulang dari master menu.
    // Harga klien tidak dipercaya (data.items klien hanya menuId/qty/seat/tambahan/notes).
    let priced
    try {
      const wantsDiscount = (data.items || []).some(
        (item: any) => (Number(item.discountAmount) || 0) > 0
      ) || (data.appliedPromotions || []).length > 0
      if (wantsDiscount) {
        const discountPermission = await assertCapability("apply_discount")
        if (!discountPermission.ok) return { success: false, message: discountPermission.message }
      }
      priced = await priceOrderInput({
        accountId,
        branchId,
        items: data.items || [],
        orderType: data.orderType,
      })
    } catch (pricingError: any) {
      return { success: false, message: pricingError.message }
    }

    // Shift wajib ada: pesanan tanpa shift membuat laporan kas dan nomor
    // antrean hilang. Jangan diam-diam menyimpan orderNumber kosong.
    let shiftIdToUse = data.shiftId || "";
    const activeShift = await Shift.findOne({
      ...(shiftIdToUse ? { _id: shiftIdToUse } : {}),
      accountId,
      branchId,
      status: "open",
    }).lean();
    if (!activeShift) {
      return { success: false, message: "Tidak ada shift kasir yang terbuka. Buka shift terlebih dahulu sebelum membuat pesanan." }
    }
    shiftIdToUse = (activeShift as any)._id.toString();

    const updatedShift = await Shift.findOneAndUpdate(
      { _id: shiftIdToUse, status: "open" },
      { $inc: { orderCounter: 1 } },
      { new: true }  // kembalikan dokumen SETELAH diupdate
    );
    const generatedOrderNumber = (updatedShift?.orderCounter || 0).toString().padStart(3, "0");

    const newOrder = await Order.create({
      accountId,
      branchId,
      staffId,
      tableId: data.tableId || "",
      tableName: data.tableName || "",
      tableAreaId: data.tableAreaId || "",
      pax: data.pax || 1,
      orderType: data.orderType || "dine-in",
      items: priced.items,
      subtotal: priced.subtotal,
      totalDiscountAmount: priced.totalDiscountAmount,
      taxes: priced.taxes,
      serviceCharges: priced.serviceCharges,
      appliedPromotions: priced.appliedPromotions,
      totalAmount: priced.totalAmount,
      shiftId: shiftIdToUse,
      orderNumber: generatedOrderNumber,
      clientOrderId: data.clientOrderId || "",
      status: "draft",
    })
    return { success: true, data: JSON.parse(JSON.stringify(newOrder)) }
  } catch (error: any) {
    return { success: false, message: error.message }
  }
}

export async function updateDraftOrderAction(
  orderId: string,
  data: {
    items: any[];
    subtotal: number;
    totalDiscountAmount: number;
    taxes: any[];
    appliedPromotions: any[];
    totalAmount: number;
    pax: number;
  }
) {
  try {
    const session = await getStaffContext()
    if (!session) return { success: false, message: "Sesi tidak valid." }
    const { branchId, accountId } = session

    await connectToDatabase()
    const order = await Order.findOne({ _id: orderId, accountId, branchId, status: "draft" })
    if (!order) {
      return { success: false, message: "Pesanan draft tidak ditemukan atau sudah tidak berstatus draft." }
    }

    // Hitung ulang harga dari master menu; diskon manual dan promo dibawa
    // ulang lewat parameter tervalidasi, bukan dari angka klien.
    let priced
    try {
      const wantsDiscount = (data.items || []).some(
        (item: any) => (Number(item.discountAmount) || 0) > 0
      )
      if (wantsDiscount) {
        const discountPermission = await assertCapability("apply_discount")
        if (!discountPermission.ok) return { success: false, message: discountPermission.message }
      }
      priced = await priceOrderInput({
        accountId,
        branchId,
        items: data.items || [],
        orderType: order.orderType,
        itemDiscounts: (data.items || []).map((item: any) => ({
          menuId: String(item.menuId),
          seat: Math.max(1, Math.floor(Number(item.seat) || 1)),
          discountAmount: Number(item.discountAmount) || 0,
        })),
        promoId: order.appliedPromotions?.[0]?.promotionId,
      })
    } catch (pricingError: any) {
      return { success: false, message: pricingError.message }
    }

    order.items = priced.items as any
    order.subtotal = priced.subtotal
    order.totalDiscountAmount = priced.totalDiscountAmount
    order.taxes = priced.taxes as any
    order.serviceCharges = priced.serviceCharges as any
    order.appliedPromotions = priced.appliedPromotions as any
    order.totalAmount = priced.totalAmount
    order.pax = data.pax || order.pax

    await order.save()
    return { success: true, data: JSON.parse(JSON.stringify(order)) }
  } catch (error: any) {
    return { success: false, message: error.message }
  }
}

export async function activateOrderAction(orderId: string, accountId: string, branchId: string) {
  try {
    const scope = await resolveBranchAccess(accountId, branchId)
    if (!scope) return { success: false, message: "Sesi tidak valid untuk cabang ini." }
    accountId = scope.accountId
    branchId = scope.branchId

    await connectToDatabase()

    // 1. Ambil order
    const order = await Order.findOne({ _id: orderId, accountId, branchId, status: "draft" })
    if (!order) {
      return { success: false, message: "Pesanan draft tidak ditemukan atau sudah aktif." }
    }

    // 2. Kumpulkan kebutuhan stok bahan baku (inventory requirements)
    const inventoryRequirements: Record<string, number> = {}

    for (const item of order.items) {
      const menu = await Menu.findOne({ _id: item.menuId, accountId, branchId }).lean()
      if (!menu) continue

      const recipe = await Recipe.findOne({ _id: menu.recipeId, accountId }).lean()
      if (!recipe) continue

      for (const ingredient of recipe.ingredients) {
        const invId = ingredient.inventoryItemId.toString()
        const qtyNeeded = ingredient.quantity * item.quantity
        inventoryRequirements[invId] = (inventoryRequirements[invId] || 0) + qtyNeeded
      }
    }

    // 3. Potong stok secara ATOMIK, dengan kompensasi bila ada yang gagal.
    const deducted: { stock: ResolvedStock; amount: number }[] = []
    for (const [invId, totalQtyNeeded] of Object.entries(inventoryRequirements)) {
      const stock = await resolveRecipeIngredientStock(invId, accountId, branchId)
      if (!stock) {
        for (const d of deducted) {
          await restoreResolvedStock(d.stock, accountId, d.amount)
        }
        return {
          success: false,
          message: `Bahan resep '${invId}' tidak ditemukan di stok cabang ini.`,
        }
      }
      const result = await deductResolvedStock(stock, accountId, Number(totalQtyNeeded))
      if (!result.success) {
        for (const d of deducted) {
          await restoreResolvedStock(d.stock, accountId, d.amount)
        }
        return {
          success: false,
          message: `Stok bahan baku '${stock.name || invId}' tidak mencukupi. (Butuh: ${totalQtyNeeded})`,
        }
      }
      deducted.push({ stock, amount: Number(totalQtyNeeded) })
    }

    const additionalRequirements = additionalRequirementsFromItems(order.items)
    const additionalResult = await deductAdditionalRequirements(accountId, branchId, additionalRequirements)
    if (!additionalResult.success) {
      for (const d of deducted) {
        await restoreResolvedStock(d.stock, accountId, d.amount)
      }
      return { success: false, message: additionalResult.message }
    }

    // 5. Inisialisasi seatPayments jika belum ada
    if (order.seatPayments.length === 0 && order.pax > 0) {
      const seatNos = [...new Set(order.items.map((i: any) => i.seat || 1))] as number[]
      
      let totalOrderSubtotal = 0;
      const seatSubtotals: Record<number, number> = {};

      seatNos.forEach((seatNo: number) => {
        const seatItems = order.items.filter((i: any) => (i.seat || 1) === seatNo)
        const sTotal = seatItems.reduce((acc: number, i: any) => {
          const additionalsTotal = (i.additionals || []).reduce((a: number, x: any) => a + x.price, 0)
          const itemDiscount = i.discountAmount || 0;
          return acc + ((i.price + additionalsTotal) * i.quantity) - itemDiscount
        }, 0)
        seatSubtotals[seatNo] = sTotal;
        totalOrderSubtotal += sTotal;
      })

      let remainingTotal = order.totalAmount;
      order.seatPayments = seatNos.map((seatNo: number, index: number) => {
        let finalSeatAmount = 0;
        if (totalOrderSubtotal > 0) {
          if (index === seatNos.length - 1) {
            finalSeatAmount = remainingTotal;
          } else {
            const ratio = seatSubtotals[seatNo] / totalOrderSubtotal;
            finalSeatAmount = Math.round(order.totalAmount * ratio);
            remainingTotal -= finalSeatAmount;
          }
        }
        return { seatNo, subtotal: finalSeatAmount, status: "unpaid", paidAmount: 0, midtransOrderId: "", paidAt: null }
      })
    }

    // 5b. Tandai meja terisi (hanya untuk dine-in dengan meja)
    if (order.tableId) {
      await Table.findOneAndUpdate(
        { _id: order.tableId, accountId, branchId },
        { status: "occupied" }
      )
    }

    // 6. Ubah status order menjadi active
    order.status = "active"
    order.paymentStatus = "unpaid"
    try {
      await order.save()
    } catch (saveError: any) {
      // Simpan gagal: kembalikan seluruh potongan stok agar tidak ada
      // stok yang hilang tanpa transaksi.
      for (const d of deducted) {
        await restoreResolvedStock(d.stock, accountId, d.amount)
      }
      await restoreAdditionalRequirements(accountId, branchId, additionalRequirements)
      return { success: false, message: `Gagal mengaktifkan pesanan: ${saveError.message}` }
    }

    // 7. Menu yang bahannya habis otomatis tidak bisa dipesan lagi.
    try {
      await refreshMenuAvailability(
        accountId,
        branchId,
        deducted.filter((d) => d.stock.kind === "inventory").map((d) => (d.stock as { kind: "inventory"; itemId: string }).itemId)
      )
    } catch (availabilityError) {
      console.error("Gagal memperbarui ketersediaan menu:", availabilityError)
    }

    return { success: true, message: "Pesanan berhasil diaktifkan dan stok telah dipotong." }
  } catch (error: any) {
    return { success: false, message: error.message }
  }
}

/**
 * Tambah item ke pesanan yang sudah aktif (pesanan susulan / second round).
 * Harga dihitung server, stok dipotong untuk item baru saja, lalu tagihan
 * dan pembagian per seat dihitung ulang tanpa mengubah seat yang sudah dibayar.
 */
export async function addItemsToActiveOrderAction(
  orderId: string,
  rawItems: any[],
  seat?: number
) {
  try {
    const session = await getStaffContext()
    if (!session) return { success: false, message: "Sesi tidak valid." }
    const { accountId, branchId } = session

    if (!Array.isArray(rawItems) || rawItems.length === 0) {
      return { success: false, message: "Tidak ada item yang ditambahkan." }
    }

    await connectToDatabase()

    const order = await Order.findOne({
      _id: orderId,
      accountId,
      branchId,
      status: { $in: ["active", "partially_paid"] },
    })
    if (!order) {
      return { success: false, message: "Pesanan aktif tidak ditemukan." }
    }
    if (order.paymentStatus === "paid") {
      return { success: false, message: "Pesanan sudah lunas dan tidak bisa ditambah." }
    }

    let priced
    try {
      priced = await priceOrderInput({
        accountId,
        branchId,
        items: rawItems,
        orderType: order.orderType,
      })
    } catch (pricingError: any) {
      return { success: false, message: pricingError.message }
    }

    const targetSeat = Math.max(
      1,
      Math.floor(Number(seat) || Math.max(...order.items.map((i: any) => i.seat || 1), 1))
    )
    const newItems = priced.items.map((item) => ({ ...item, seat: targetSeat, status: "pending" }))

    // Potong stok hanya untuk item yang baru ditambahkan.
    const requirements: Record<string, number> = {}
    for (const item of newItems) {
      const menu = await Menu.findOne({ _id: item.menuId, accountId, branchId }).lean()
      if (!menu || !(menu as any).recipeId) continue
      const recipe = await Recipe.findOne({ _id: (menu as any).recipeId, accountId }).lean()
      if (!recipe) continue
      for (const ingredient of (recipe as any).ingredients) {
        const invId = ingredient.inventoryItemId.toString()
        requirements[invId] = (requirements[invId] || 0) + ingredient.quantity * item.quantity
      }
    }

    const deducted: { stock: ResolvedStock; amount: number }[] = []
    for (const [invId, amount] of Object.entries(requirements)) {
      const stock = await resolveRecipeIngredientStock(invId, accountId, branchId)
      if (!stock) {
        for (const d of deducted) {
          await restoreResolvedStock(d.stock, accountId, d.amount)
        }
        return {
          success: false,
          message: `Bahan resep '${invId}' tidak ditemukan di stok cabang ini.`,
        }
      }
      const result = await deductResolvedStock(stock, accountId, amount)
      if (!result.success) {
        for (const d of deducted) {
          await restoreResolvedStock(d.stock, accountId, d.amount)
        }
        return {
          success: false,
          message: `Stok bahan baku '${stock.name || invId}' tidak mencukupi.`,
        }
      }
      deducted.push({ stock, amount })
    }

    const additionalRequirements = additionalRequirementsFromItems(newItems)
    const additionalResult = await deductAdditionalRequirements(accountId, branchId, additionalRequirements)
    if (!additionalResult.success) {
      for (const d of deducted) {
        await restoreResolvedStock(d.stock, accountId, d.amount)
      }
      return { success: false, message: additionalResult.message }
    }

    order.items = [...order.items, ...newItems] as any

    const promoDiscount = (order.appliedPromotions || []).reduce(
      (sum: number, p: any) => sum + (p.amountDeducted || 0),
      0
    )
    const totals = totalsForExistingItems({
      items: order.items,
      taxes: order.taxes as any,
      serviceCharges: order.serviceCharges as any,
      promoDiscount,
    })

    order.subtotal = totals.baseSubtotal
    order.totalDiscountAmount = totals.totalDiscountAmount
    order.taxes = totals.taxes as any
    order.serviceCharges = totals.serviceCharges as any
    order.totalAmount = totals.grandTotal

    // Bagi ulang tagihan per seat. Seat yang sudah dibayar tidak diubah.
    const seats = ([...new Set((order.items as any[]).map((i: any) => i.seat || 1))] as number[]).sort((a, b) => a - b)
    const paidBySeat = new Map<number, { status: string; paidAmount: number; midtransOrderId: string; paidAt: any }>()
    for (const sp of (order.seatPayments as any[]) || []) {
      if (sp.status === "paid") {
        paidBySeat.set(sp.seatNo, {
          status: sp.status,
          paidAmount: sp.paidAmount,
          midtransOrderId: sp.midtransOrderId || "",
          paidAt: sp.paidAt,
        })
      }
    }

    const unpaidSeats = seats.filter((s) => !paidBySeat.has(s))
    const paidTotal = [...paidBySeat.values()].reduce((sum, v) => sum + v.paidAmount, 0)
    const remaining = Math.max(0, order.totalAmount - paidTotal)

    order.seatPayments = seats.map((seatNo: number) => {
      const paid = paidBySeat.get(seatNo)
      if (paid) {
        return { seatNo, subtotal: paid.paidAmount, ...paid }
      }
      const seatTotal = order.items
        .filter((i: any) => (i.seat || 1) === seatNo)
        .reduce((acc: number, i: any) => {
          const addTotal = (i.additionals || []).reduce((a: number, x: any) => a + x.price, 0)
          return acc + (i.price + addTotal) * i.quantity - (i.discountAmount || 0)
        }, 0)
      const seatSubtotalAll = order.items.reduce((acc: number, i: any) => {
        const addTotal = (i.additionals || []).reduce((a: number, x: any) => a + x.price, 0)
        return acc + (i.price + addTotal) * i.quantity - (i.discountAmount || 0)
      }, 0)
      const ratio = seatSubtotalAll > 0 ? seatTotal / seatSubtotalAll : 0
      const amount = Math.round(order.totalAmount * ratio)
      return {
        seatNo,
        subtotal: amount,
        status: "unpaid",
        paidAmount: 0,
        midtransOrderId: "",
        paidAt: null,
      }
    })

    // Selisih pembulatan dimasukkan ke seat belum-bayar terakhir.
    const assigned = order.seatPayments.reduce((sum: number, sp: any) => sum + sp.subtotal, 0)
    if (unpaidSeats.length > 0 && assigned !== order.totalAmount) {
      const lastUnpaid = order.seatPayments.filter((sp: any) => sp.status === "unpaid").pop()
      if (lastUnpaid) lastUnpaid.subtotal += order.totalAmount - assigned
    }

    if (order.status === "partially_paid") {
      order.paymentStatus = "partial"
    }

    try {
      await order.save()
    } catch (saveError: any) {
      for (const d of deducted) {
        await restoreResolvedStock(d.stock, accountId, d.amount)
      }
      await restoreAdditionalRequirements(accountId, branchId, additionalRequirements)
      return { success: false, message: `Gagal menambah item: ${saveError.message}` }
    }

    try {
      await refreshMenuAvailability(
        accountId,
        branchId,
        deducted.filter((d) => d.stock.kind === "inventory").map((d) => (d.stock as { kind: "inventory"; itemId: string }).itemId)
      )
    } catch (availabilityError) {
      console.error("Gagal memperbarui ketersediaan menu:", availabilityError)
    }

    return { success: true, data: JSON.parse(JSON.stringify(order)) }
  } catch (error: any) {
    return { success: false, message: error.message }
  }
}

/**
 * Inisialisasi seatPayments untuk order yang sudah active tapi belum punya seatPayments
 */
export async function initializeSeatPaymentsAction(orderId: string) {
  try {
    const session = await getStaffContext()
    if (!session) return { success: false, message: "Sesi tidak valid." }
    const { branchId, accountId } = session

    await connectToDatabase()
    const order = await Order.findOne({ _id: orderId, accountId, branchId })
    if (!order) return { success: false, message: "Order tidak ditemukan" }

    if (order.seatPayments.length > 0) {
      return { success: true, data: JSON.parse(JSON.stringify(order.seatPayments)) }
    }

    const seatNos: number[] = [...new Set<number>(order.items.map((i: any) => i.seat || 1))]
    const allocations = allocateSeatPayments(
      seatNos.map((seatNo) => {
        const seatItems = order.items.filter((i: any) => (i.seat || 1) === seatNo)
        const rawSubtotal = seatItems.reduce((acc: number, i: any) => {
          const additionalsTotal = (i.additionals || []).reduce((a: number, x: any) => a + x.price, 0)
          return acc + ((i.price + additionalsTotal) * i.quantity) - (i.discountAmount || 0)
        }, 0)
        return { seatNo, rawSubtotal }
      }),
      order.totalAmount
    )

    order.seatPayments = allocations.map((seat) => ({
      seatNo: seat.seatNo,
      subtotal: seat.subtotal,
      status: seat.status,
      paidAmount: seat.paidAmount,
      midtransOrderId: "",
      paidAt: null,
    }))
    await order.save()

    return { success: true, data: JSON.parse(JSON.stringify(order.seatPayments)) }
  } catch (error: any) {
    return { success: false, message: error.message }
  }
}

/**
 * Simpan midtransOrderId ke seatPayment sebelum pembayaran dimulai
 */
export async function recordMidtransOrderIdAction(
  orderId: string,
  mode: "all" | "split",
  midtransOrderId: string,
  seatNos?: number[]
) {
  try {
    const session = await getStaffContext()
    if (!session) return { success: false, message: "Sesi tidak valid." }
    const { branchId, accountId } = session

    await connectToDatabase()
    const order = await Order.findOne({ _id: orderId, accountId, branchId })
    if (!order) return { success: false, message: "Order tidak ditemukan" }

    if (mode === "all") {
      order.seatPayments.forEach((sp: any) => {
        sp.midtransOrderId = midtransOrderId
      })
    } else if (mode === "split" && seatNos) {
      order.seatPayments.forEach((sp: any) => {
        if (seatNos.includes(sp.seatNo)) {
          sp.midtransOrderId = midtransOrderId
        }
      })
    }

    await order.save()
    return { success: true }
  } catch (error: any) {
    return { success: false, message: error.message }
  }
}

export async function voidOrderAction(orderId: string, voidReason: string) {
  try {
    const permission = await assertCapability("void_order")
    if (!permission.ok) return { success: false, message: permission.message }

    const session = await getStaffContext()
    if (!session) return { success: false, message: "Sesi tidak valid." }
    const { staffId, branchId, accountId } = session

    await connectToDatabase()
    const order = await Order.findOne({ _id: orderId, accountId, branchId })
    if (!order) return { success: false, message: "Pesanan tidak ditemukan." }

    if (order.status !== "active" && order.status !== "partially_paid" && order.status !== "draft") {
      return { success: false, message: "Hanya pesanan draft, aktif, atau sebagian dibayar yang dapat dibatalkan." }
    }

    if (order.status === "active" || order.status === "partially_paid") {
      for (const item of order.items) {
        const menu = await Menu.findOne({ _id: item.menuId, accountId, branchId }).lean()
        if (!menu) continue
        const recipe = await Recipe.findOne({ _id: menu.recipeId, accountId }).lean()
        if (!recipe) continue

        const itemRequirements: Record<string, number> = {}
        for (const ingredient of recipe.ingredients) {
          const invId = ingredient.inventoryItemId.toString()
          const qtyNeeded = ingredient.quantity * item.quantity
          itemRequirements[invId] = (itemRequirements[invId] || 0) + qtyNeeded
        }

        const isPreparingOrReady = item.status === "preparing" || item.status === "ready" || item.status === "served"

        for (const [invId, totalQtyNeeded] of Object.entries(itemRequirements)) {
          const stock = await resolveRecipeIngredientStock(invId, accountId, branchId)
          if (!stock) continue
          const amount = Number(totalQtyNeeded)
          if (!isPreparingOrReady) {
            // Jika belum dimasak (pending), kembalikan ke stok murni
            await restoreResolvedStock(stock, accountId, amount, "void - dikembalikan");
          } else {
            // Jika sudah/sedang dimasak, catat sebagai waste by cancel.
            // Karena saat aktif sudah dicatat sebagai pengeluaran (penjualan),
            // kita harus kembalikan dulu (koreksi), lalu keluarkan lagi sebagai waste.
            await restoreResolvedStock(stock, accountId, amount, "koreksi batal pesanan");
            await deductResolvedStock(stock, accountId, amount, "pembatalan");
          }
        }

        const addRequirements = additionalRequirementsFromItems([item])
        if (Object.keys(addRequirements).length > 0) {
          if (!isPreparingOrReady) {
            await restoreAdditionalRequirements(accountId, branchId, addRequirements, "void - dikembalikan")
          } else {
            await restoreAdditionalRequirements(accountId, branchId, addRequirements, "koreksi batal pesanan")
            await deductAdditionalRequirements(accountId, branchId, addRequirements, "pembatalan")
          }
        }
      }
    }

    for (const item of order.items) {
      const isPreparingOrReady = item.status === "preparing" || item.status === "ready" || item.status === "served"
      const inventoryAction = (order.status === "active" || order.status === "partially_paid")
        ? (isPreparingOrReady ? "waste" : "return")
        : "none"

      order.voidedItems.push({
        menuId: item.menuId,
        menuName: item.menuName,
        quantity: item.quantity,
        price: item.price,
        voidReason,
        voidedBy: staffId,
        voidedAt: new Date(),
        inventoryAction
      })
    }

    const paidCash = order.payments
      .filter((p: any) => p.method === "cash")
      .reduce((sum: number, p: any) => sum + (p.amount || 0), 0)

    // 1) Refund non-tunai dulu lewat Midtrans. Kalau gagal, pesanan tidak
    // dibatalkan supaya tidak ada uang pelanggan yang "hilang" tanpa jejak.
    if (order.refunds.length === 0) {
      const nonCashPayments = order.payments.filter((p: any) => p.method !== "cash" && (p.amount || 0) > 0)
      for (const payment of nonCashPayments) {
        const seatRef =
          order.seatPayments.find((sp: any) => sp.midtransOrderId)?.midtransOrderId || ""
        const reference = payment.referenceId || seatRef
        const result = await refundMidtransTransaction({
          midtransOrderId: reference,
          amount: payment.amount,
          reason: `Pembatalan pesanan: ${voidReason}`,
        })
        if (!result.success) {
          return {
            success: false,
            message: `Refund non-tunai (${payment.method}) gagal: ${result.message}. Pesanan belum dibatalkan.`,
          }
        }
        order.refunds.push({
          amount: payment.amount,
          reason: `Pembatalan pesanan: ${voidReason}`,
          refundedBy: staffId,
          refundMethod: payment.method,
          refundedAt: new Date(),
        })
      }
    }

    // 2) Refund tunai lewat laci kas shift yang sedang terbuka.
    if (paidCash > 0) {
      const shift = await Shift.findOne({ accountId, branchId, staffId, status: "open" })
      if (!shift) {
        return { success: false, message: "Tidak bisa membatalkan pesanan yang sudah dibayar tanpa shift kasir terbuka untuk pengembalian uang." }
      }
      shift.cashDrawerTransactions.push({
        type: "out",
        amount: paidCash,
        reason: `Pembatalan Order #${order._id.toString().slice(-6).toUpperCase()} - ${voidReason}`,
      })
      shift.expectedCash -= paidCash
      await shift.save()

      order.refunds.push({
        amount: paidCash,
        reason: `Pembatalan pesanan: ${voidReason}`,
        refundedBy: staffId,
        refundMethod: "cash",
        refundedAt: new Date(),
      })
    }

    order.items = []
    order.status = "voided"
    order.paymentStatus = order.payments.length > 0 ? "refunded" : "unpaid"
    order.subtotal = 0
    order.totalAmount = 0
    order.seatPayments = []

    if (order.tableId) {
      await Table.findOneAndUpdate({ _id: order.tableId, accountId, branchId }, { status: "available" })
    }

    await order.save()
    return { success: true, message: "Pesanan berhasil dibatalkan." }
  } catch (error: any) {
    return { success: false, message: error.message }
  }
}

export async function refundOrderAction(orderId: string, reason: string, requestedAmount?: number) {
  try {
    const permission = await assertCapability("refund_order")
    if (!permission.ok) return { success: false, message: permission.message }

    const session = await getStaffContext()
    if (!session) return { success: false, message: "Sesi tidak valid." }
    const { staffId, branchId, accountId } = session

    await connectToDatabase()
    const order = await Order.findOne({ _id: orderId, accountId, branchId })
    if (!order) return { success: false, message: "Pesanan tidak ditemukan." }

    if (order.status !== "completed" && order.status !== "refunded") {
      return { success: false, message: "Hanya pesanan yang sudah selesai yang dapat direfund." }
    }

    const paidCash = order.payments
      .filter((p: any) => p.method === "cash")
      .reduce((sum: number, p: any) => sum + (p.amount || 0), 0)
    const paidNonCash = order.payments
      .filter((p: any) => p.method !== "cash")
      .reduce((sum: number, p: any) => sum + (p.amount || 0), 0)

    const cashRefunded = order.refunds
      .filter((r: any) => (r.refundMethod || "cash") === "cash")
      .reduce((sum: number, r: any) => sum + (r.amount || 0), 0)
    const nonCashRefunded = order.refunds
      .filter((r: any) => (r.refundMethod || "cash") !== "cash")
      .reduce((sum: number, r: any) => sum + (r.amount || 0), 0)

    const remainingCash = Math.max(0, paidCash - cashRefunded)
    const remainingNonCash = Math.max(0, paidNonCash - nonCashRefunded)
    const available = remainingCash + remainingNonCash

    if (available <= 0) {
      return { success: false, message: "Pesanan ini sudah direfund seluruhnya." }
    }

    // Jumlah refund tidak boleh melebihi uang yang benar-benar diterima.
    const amount = requestedAmount && requestedAmount > 0
      ? Math.min(Math.round(requestedAmount), available)
      : available

    const cashPortion = Math.min(amount, remainingCash)
    const nonCashPortion = amount - cashPortion

    // 1) Non-tunai dikembalikan ke metode asalnya lewat Midtrans.
    if (nonCashPortion > 0) {
      const seatRef = order.seatPayments.find((sp: any) => sp.midtransOrderId)?.midtransOrderId || ""
      let remainingToRefund = nonCashPortion
      for (const payment of order.payments.filter((p: any) => p.method !== "cash" && (p.amount || 0) > 0)) {
        if (remainingToRefund <= 0) break
        const take = Math.min(payment.amount, remainingToRefund)
        const result = await refundMidtransTransaction({
          midtransOrderId: payment.referenceId || seatRef,
          amount: take,
          reason,
        })
        if (!result.success) {
          return {
            success: false,
            message: `Refund non-tunai (${payment.method}) gagal: ${result.message}`,
          }
        }
        order.refunds.push({
          amount: take,
          reason,
          refundedBy: staffId,
          refundMethod: payment.method,
          refundedAt: new Date(),
        })
        remainingToRefund -= take
      }
    }

    // 2) Tunai keluar dari laci kas shift yang terbuka.
    if (cashPortion > 0) {
      const shift = await Shift.findOne({ accountId, branchId, staffId, status: "open" })
      if (!shift) {
        return { success: false, message: "Buka shift kasir terlebih dahulu untuk mencatat pengembalian uang tunai." }
      }
      shift.cashDrawerTransactions.push({
        type: "out",
        amount: cashPortion,
        reason: `Refund Order #${orderId.slice(-6).toUpperCase()}`,
      })
      shift.expectedCash -= cashPortion
      await shift.save()

      order.refunds.push({
        amount: cashPortion,
        reason,
        refundedBy: staffId,
        refundMethod: "cash",
        refundedAt: new Date(),
      })
    }

    const totalRefunded = order.refunds.reduce((sum: number, r: any) => sum + (r.amount || 0), 0)
    const fullyRefunded = totalRefunded >= paidCash + paidNonCash
    order.status = fullyRefunded ? "refunded" : "completed"
    order.paymentStatus = fullyRefunded ? "refunded" as any : order.paymentStatus
    await order.save()

    return {
      success: true,
      message: fullyRefunded
        ? "Pesanan berhasil direfund seluruhnya."
        : `Refund sebagian berhasil: Rp ${amount.toLocaleString("id-ID")}.`,
    }
  } catch (error: any) {
    return { success: false, message: error.message }
  }
}

/** Ambil pesanan aktif (belum lunas) untuk satu meja. */
export async function getActiveOrderForTableAction(tableId: string) {
  try {
    const session = await getStaffContext()
    if (!session) return { success: false, message: "Sesi tidak valid.", data: null }

    await connectToDatabase()
    const order = await Order.findOne({
      accountId: session.accountId,
      branchId: session.branchId,
      tableId,
      status: { $in: ["active", "partially_paid"] },
    })
      .sort({ createdAt: -1 })
      .lean()

    return { success: true, data: order ? JSON.parse(JSON.stringify(order)) : null }
  } catch (error: any) {
    return { success: false, message: error.message, data: null }
  }
}

export async function getOrderByIdAction(orderId: string) {
  try {
    const session = await getStaffContext()
    if (!session) return { success: false, message: "Sesi tidak valid." }
    const { staffId, branchId, accountId } = session

    await connectToDatabase()
    const order = await Order.findOne({ _id: orderId, accountId, branchId }).lean()
    
    if (!order) {
      return { success: false, message: "Pesanan tidak ditemukan." }
    }

    return { success: true, data: JSON.parse(JSON.stringify(order)) }
  } catch (error: any) {
    return { success: false, message: error.message }
  }
}

/**
 * Gabungkan satu atau lebih pesanan (sourceOrderIds) ke dalam targetOrderId.
 * Item dari source dipindahkan ke target, seat nomor digeser agar tidak tumpang tindih.
 * Source orders di-void (tanpa pengembalian stok) dan mejanya dibebaskan.
 */
export async function mergeOrdersAction(targetOrderId: string, sourceOrderIds: string[]) {
  try {
    const session = await getStaffContext()
    if (!session) return { success: false, message: "Sesi tidak valid." }
    const { staffId, branchId, accountId } = session

    await connectToDatabase()

    // Ambil target order
    const targetOrder = await Order.findOne({ _id: targetOrderId, accountId, branchId, status: { $in: ["active", "partially_paid"] } })
    if (!targetOrder) return { success: false, message: "Pesanan target tidak ditemukan atau tidak aktif." }

    // Iterasi setiap source order
    for (const sourceOrderId of sourceOrderIds) {
      const sourceOrder = await Order.findOne({ _id: sourceOrderId, accountId, branchId, status: { $in: ["active", "partially_paid"] } })
      if (!sourceOrder) continue

      // Cari seat number tertinggi di target order saat ini
      const maxSeatInTarget = targetOrder.items.reduce((max: number, item: any) => {
        return Math.max(max, item.seat || 1)
      }, 0)

      // Pindahkan setiap item dari source ke target, dengan seat digeser
      for (const sourceItem of sourceOrder.items) {
        const shiftedSeat = (sourceItem.seat || 1) + maxSeatInTarget
        targetOrder.items.push({
          menuId: sourceItem.menuId,
          menuName: sourceItem.menuName,
          seat: shiftedSeat,
          quantity: sourceItem.quantity,
          paidQuantity: sourceItem.paidQuantity || 0,
          price: sourceItem.price,
          notes: sourceItem.notes || "",
          discountAmount: sourceItem.discountAmount || 0,
          additionals: sourceItem.additionals || [],
          status: sourceItem.status,
          kitchenStation: sourceItem.kitchenStation || "",
          preparedAt: sourceItem.preparedAt || null,
          servedAt: sourceItem.servedAt || null,
          taxIncluded: sourceItem.taxIncluded || false,
          taxes: sourceItem.taxes,
          // Tag asal item untuk keperluan un-merge
          mergedFromOrderId: sourceOrder._id.toString(),
          mergedFromTableName: sourceOrder.tableName || `Order #${sourceOrder._id.toString().slice(-6).toUpperCase()}`,
        })
      }

      // Pindahkan juga applied promotions (jika ada, pastikan tidak duplikat)
      for (const promo of (sourceOrder.appliedPromotions || [])) {
        const alreadyExists = targetOrder.appliedPromotions.some(
          (p: any) => p.promotionId === promo.promotionId.toString()
        )
        if (!alreadyExists) {
          targetOrder.appliedPromotions.push({
            promotionId: promo.promotionId,
            name: promo.name,
            type: promo.type,
            value: promo.value,
            amountDeducted: promo.amountDeducted,
          })
        }
      }

      // Void source order (tanpa pengembalian stok - item sudah dipindah)
      sourceOrder.voidedItems = sourceOrder.items.map((item: any) => ({
        menuId: item.menuId,
        menuName: item.menuName,
        quantity: item.quantity,
        price: item.price,
        voidReason: `Digabungkan ke Order #${targetOrderId.slice(-6).toUpperCase()}`,
        voidedBy: staffId,
        voidedAt: new Date(),
        inventoryAction: "none", // Tidak kembalikan stok - item hanya dipindah
      }))
      sourceOrder.items = []
      sourceOrder.status = "voided"
      sourceOrder.subtotal = 0
      sourceOrder.totalAmount = 0
      sourceOrder.totalDiscountAmount = 0
      sourceOrder.seatPayments = []

      // Bebaskan meja source
      if (sourceOrder.tableId) {
        await Table.findByIdAndUpdate(sourceOrder.tableId, { status: "available" })
      }

      await sourceOrder.save()
    }

    // Hitung ulang subtotal, discount, taxes, totalAmount untuk target order
    let newSubtotal = 0
    for (const item of targetOrder.items) {
      const additionalsTotal = (item.additionals || []).reduce((acc: number, a: any) => acc + a.price, 0)
      const itemDiscount = item.discountAmount || 0
      newSubtotal += ((item.price + additionalsTotal) * item.quantity) - itemDiscount
    }

    // Hitung total diskon dari appliedPromotions
    let newTotalDiscount = 0
    for (const promo of (targetOrder.appliedPromotions || [])) {
      newTotalDiscount += promo.amountDeducted || 0
    }

    // Hitung ulang pajak (berdasarkan persentase yang sama dengan sebelumnya)
    let newTaxTotal = 0
    const updatedTaxes = (targetOrder.taxes || []).map((tax: any) => {
      const taxAmount = Math.round(newSubtotal * (tax.percentage / 100))
      newTaxTotal += taxAmount
      return { ...tax, amount: taxAmount }
    })

    const newTotalAmount = newSubtotal + newTaxTotal

    targetOrder.subtotal = newSubtotal
    targetOrder.totalDiscountAmount = newTotalDiscount
    targetOrder.taxes = updatedTaxes
    targetOrder.totalAmount = newTotalAmount

    // Re-generate seatPayments agar split per seat akurat
    const seatNos: number[] = [...new Set<number>(targetOrder.items.map((i: any) => i.seat || 1))]
    let totalOrderSubtotal = 0
    const seatSubtotals: Record<number, number> = {}

    seatNos.forEach((seatNo: number) => {
      const seatItems = targetOrder.items.filter((i: any) => (i.seat || 1) === seatNo)
      const sTotal = seatItems.reduce((acc: number, i: any) => {
        const additionalsTotal = (i.additionals || []).reduce((a: number, x: any) => a + x.price, 0)
        const itemDiscount = i.discountAmount || 0
        return acc + ((i.price + additionalsTotal) * i.quantity) - itemDiscount
      }, 0)
      seatSubtotals[seatNo] = sTotal
      totalOrderSubtotal += sTotal
    })

    let remainingTotal = newTotalAmount
    targetOrder.seatPayments = seatNos.map((seatNo: number, index: number) => {
      let finalSeatAmount = 0
      if (totalOrderSubtotal > 0) {
        if (index === seatNos.length - 1) {
          finalSeatAmount = remainingTotal
        } else {
          const ratio = seatSubtotals[seatNo] / totalOrderSubtotal
          finalSeatAmount = Math.round(newTotalAmount * ratio)
          remainingTotal -= finalSeatAmount
        }
      }
      return { seatNo, subtotal: finalSeatAmount, status: "unpaid", paidAmount: 0, midtransOrderId: "", paidAt: null }
    })

    // Pastikan pax diupdate (total unik seat)
    targetOrder.pax = seatNos.length

    await targetOrder.save()

    return { success: true, data: JSON.parse(JSON.stringify(targetOrder)) }
  } catch (error: any) {
    return { success: false, message: error.message }
  }
}

/**
 * Pisahkan item-item yang berasal dari mergedFromOrderId tertentu
 * menjadi Order baru yang aktif. Stok TIDAK dipotong ulang.
 */
export async function unmergeOrderAction(mergedOrderId: string, mergedFromOrderId: string) {
  try {
    const session = await getStaffContext()
    if (!session) return { success: false, message: "Sesi tidak valid." }
    const { staffId, branchId, accountId } = session

    await connectToDatabase()

    // 1. Ambil merged order
    const mergedOrder = await Order.findOne({
      _id: mergedOrderId,
      accountId,
      branchId,
      status: "active", // Hanya izinkan un-merge pada order yang masih active
    })
    if (!mergedOrder) {
      return { success: false, message: "Pesanan tidak ditemukan atau tidak dalam status aktif." }
    }

    // 2. Pisahkan item berdasarkan mergedFromOrderId
    const itemsToSplit = mergedOrder.items.filter(
      (i: any) => i.mergedFromOrderId === mergedFromOrderId
    )
    if (itemsToSplit.length === 0) {
      return { success: false, message: "Tidak ada item yang cocok dari tagihan asal ini." }
    }

    // Ambil nama meja asal dari item pertama
    const originalTableName = itemsToSplit[0].mergedFromTableName || "Meja Terpisah"

    // 3. Normalisasi nomor seat item yang akan dipisah (mulai ulang dari 1)
    const uniqueOldSeats: number[] = [...new Set<number>(itemsToSplit.map((i: any) => i.seat || 1))].sort((a, b) => a - b)
    const seatMapping: Record<number, number> = {}
    uniqueOldSeats.forEach((oldSeat, idx) => {
      seatMapping[oldSeat] = idx + 1
    })

    // 4. Hitung subtotal item yang akan dipisah
    let newSubtotal = 0
    const newItems = itemsToSplit.map((item: any) => {
      const additionalsTotal = (item.additionals || []).reduce((acc: number, a: any) => acc + a.price, 0)
      const itemDiscount = item.discountAmount || 0
      newSubtotal += ((item.price + additionalsTotal) * item.quantity) - itemDiscount
      return {
        menuId: item.menuId,
        menuName: item.menuName,
        seat: seatMapping[item.seat || 1] || 1,
        quantity: item.quantity,
        paidQuantity: 0,
        price: item.price,
        notes: item.notes || "",
        discountAmount: item.discountAmount || 0,
        additionals: item.additionals || [],
        status: item.status,
        kitchenStation: item.kitchenStation || "",
        preparedAt: item.preparedAt || null,
        servedAt: item.servedAt || null,
        taxIncluded: item.taxIncluded || false,
        taxes: item.taxes,
        mergedFromOrderId: "", // Bersihkan tag merge pada order baru
        mergedFromTableName: "",
      }
    })

    // 5. Hitung pajak untuk order baru (gunakan persentase yang sama)
    let newTaxTotal = 0
    const newTaxes = (mergedOrder.taxes || []).map((tax: any) => {
      const taxAmount = Math.round(newSubtotal * (tax.percentage / 100))
      newTaxTotal += taxAmount
      return { name: tax.name, percentage: tax.percentage, amount: taxAmount }
    })
    const newTotalAmount = newSubtotal + newTaxTotal

    // 6. Generate seatPayments untuk order baru
    const newSeatNos = Object.values(seatMapping) as number[]
    const newSeatSubtotals: Record<number, number> = {}
    let newTotalSub = 0
    newSeatNos.forEach((seatNo) => {
      const seatItems = newItems.filter((i: any) => i.seat === seatNo)
      const sTotal = seatItems.reduce((acc: number, i: any) => {
        const addTotal = (i.additionals || []).reduce((a: number, x: any) => a + x.price, 0)
        return acc + ((i.price + addTotal) * i.quantity) - (i.discountAmount || 0)
      }, 0)
      newSeatSubtotals[seatNo] = sTotal
      newTotalSub += sTotal
    })

    let remTotal = newTotalAmount
    const newSeatPayments = newSeatNos.map((seatNo, index) => {
      let amt = 0
      if (newTotalSub > 0) {
        if (index === newSeatNos.length - 1) {
          amt = remTotal
        } else {
          const ratio = newSeatSubtotals[seatNo] / newTotalSub
          amt = Math.round(newTotalAmount * ratio)
          remTotal -= amt
        }
      }
      return { seatNo, subtotal: amt, status: "unpaid", paidAmount: 0, midtransOrderId: "", paidAt: null }
    })

    // 7. Buat Order baru dengan status active (stok tidak dipotong ulang)
    await Order.create({
      accountId,
      branchId,
      staffId,
      pax: newSeatNos.length,
      tableId: "",            // Tanpa meja — kasir/waitress bisa re-assign manual
      tableAreaId: "",
      tableName: originalTableName,
      orderType: mergedOrder.orderType || "dine-in",
      status: "active",
      paymentStatus: "unpaid",
      items: newItems,
      subtotal: newSubtotal,
      totalDiscountAmount: 0,
      taxes: newTaxes,
      totalAmount: newTotalAmount,
      seatPayments: newSeatPayments,
      appliedPromotions: [],
      notes: `(Dipisahkan dari Order #${mergedOrderId.slice(-6).toUpperCase()})`,
    })

    // 8. Hapus item yang dipisah dari merged order
    mergedOrder.items = mergedOrder.items.filter(
      (i: any) => i.mergedFromOrderId !== mergedFromOrderId
    )

    // 9. Hitung ulang total merged order yang tersisa
    let remainingSubtotal = 0
    for (const item of mergedOrder.items) {
      const additionalsTotal = (item.additionals || []).reduce((acc: number, a: any) => acc + a.price, 0)
      const itemDiscount = item.discountAmount || 0
      remainingSubtotal += ((item.price + additionalsTotal) * item.quantity) - itemDiscount
    }

    let remainingTaxTotal = 0
    const remainingTaxes = (mergedOrder.taxes || []).map((tax: any) => {
      const taxAmount = Math.round(remainingSubtotal * (tax.percentage / 100))
      remainingTaxTotal += taxAmount
      return { ...tax._doc || tax, amount: taxAmount }
    })
    const remainingTotal = remainingSubtotal + remainingTaxTotal

    mergedOrder.subtotal = remainingSubtotal
    mergedOrder.taxes = remainingTaxes
    mergedOrder.totalAmount = remainingTotal

    // 10. Re-generate seatPayments untuk merged order yang tersisa
    const remSeatNos: number[] = [...new Set<number>(mergedOrder.items.map((i: any) => i.seat || 1))]
    const remSeatSubtotals: Record<number, number> = {}
    let remTotalSub = 0

    remSeatNos.forEach((seatNo: number) => {
      const seatItems = mergedOrder.items.filter((i: any) => (i.seat || 1) === seatNo)
      const sTotal = seatItems.reduce((acc: number, i: any) => {
        const additionalsTotal = (i.additionals || []).reduce((a: number, x: any) => a + x.price, 0)
        const itemDiscount = i.discountAmount || 0
        return acc + ((i.price + additionalsTotal) * i.quantity) - itemDiscount
      }, 0)
      remSeatSubtotals[seatNo] = sTotal
      remTotalSub += sTotal
    })

    let remSeatTotal = remainingTotal
    mergedOrder.seatPayments = remSeatNos.map((seatNo: number, index: number) => {
      let finalAmt = 0
      if (remTotalSub > 0) {
        if (index === remSeatNos.length - 1) {
          finalAmt = remSeatTotal
        } else {
          const ratio = remSeatSubtotals[seatNo] / remTotalSub
          finalAmt = Math.round(remainingTotal * ratio)
          remSeatTotal -= finalAmt
        }
      }
      return { seatNo, subtotal: finalAmt, status: "unpaid", paidAmount: 0, midtransOrderId: "", paidAt: null }
    })

    mergedOrder.pax = remSeatNos.length

    await mergedOrder.save()

    return { success: true, data: JSON.parse(JSON.stringify(mergedOrder)) }
  } catch (error: any) {
    return { success: false, message: error.message }
  }
}
