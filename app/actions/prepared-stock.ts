"use server"

import { connectToDatabase } from "@/lib/mongodb"
import PreparedStock from "@/model/prepared-stock"
import PreparedIngredient from "@/model/prepared-ingredient"
import { inventoryItem } from "@/model/inventory-item"
import Branch from "@/model/branch"
import { guardAdmin, guardRead, UNAUTHORIZED } from "@/lib/action-guard"
import { resolveAdminScope } from "@/lib/auth"
import { applyStockMovement } from "@/lib/inventory"

export async function getPreparedStocksAction(accountId: string) {
  try {
    const scope = await guardRead(accountId)
    if (!scope) return { ...UNAUTHORIZED, data: [] }
    accountId = scope
    await connectToDatabase()

    const filter: Record<string, unknown> = { accountId }
    const session = await resolveAdminScope(accountId)
    if (session && session.role !== "superadmin" && session.branchId) {
      filter.branchId = session.branchId
    }

    const stocks = await PreparedStock.find(filter)
      .populate({ path: "branchId", model: Branch, select: "name" })
      .sort({ name: 1 })
      .lean()
    return { success: true, data: JSON.parse(JSON.stringify(stocks)) }
  } catch (error: any) {
    return { success: false, message: error.message, data: [] }
  }
}

/**
 * Ubah raw stock (item inventory) menjadi prepared stock. Item raw harus
 * menjadi acuan (sourcePurchaseItemId) salah satu prepared ingredient.
 */
export async function convertRawToPreparedStockAction(
  accountId: string,
  inventoryItemId: string,
  preparedIngredientId: string,
  rawAmount: number,
  rawUnit: string | undefined,
  resultUsageQty?: number,
  resultUnit?: string
) {
  try {
    const scope = await guardAdmin(accountId)
    if (!scope) return UNAUTHORIZED
    accountId = scope
    await connectToDatabase()

    const amount = Number(rawAmount)
    if (!Number.isFinite(amount) || amount <= 0) {
      return { success: false, message: "Jumlah bahan mentah harus lebih dari 0." }
    }

    const rawItem = await inventoryItem.findOne({ _id: inventoryItemId, accountId })
    if (!rawItem) return { success: false, message: "Item raw stock tidak ditemukan." }
    if (!rawItem.branchId) return { success: false, message: "Item raw stock tidak memiliki cabang." }

    const session = await resolveAdminScope(accountId)
    if (session && session.role !== "superadmin" && session.branchId && String(rawItem.branchId) !== String(session.branchId)) {
      return { success: false, message: "Item raw stock berada di cabang lain." }
    }

    const prepared: any = await PreparedIngredient.findOne({ _id: preparedIngredientId, accountId }).lean()
    if (!prepared) return { success: false, message: "Prepared ingredient tidak ditemukan." }
    if (!prepared.sourcePurchaseItemId || !rawItem.purchaseItemId ||
      String(prepared.sourcePurchaseItemId) !== String(rawItem.purchaseItemId)) {
      return { success: false, message: "Item raw stock ini bukan bahan mentah acuan prepared ingredient tersebut." }
    }

    const resultQty = resultUsageQty === undefined ? amount : Number(resultUsageQty)
    if (!Number.isFinite(resultQty) || resultQty <= 0) {
      return { success: false, message: "Hasil prepared stock harus lebih dari 0." }
    }
    if (resultUsageQty === undefined && rawItem.usageUnit !== prepared.usageUnit) {
      return { success: false, message: `Satuan pakai berbeda (${rawItem.usageUnit} vs ${prepared.usageUnit}); isi jumlah hasil prepared stock secara manual.` }
    }

    // Jumlah raw bisa diisi dalam satuan stok (mis. KG) atau satuan pakai (mis. G).
    const rawConversion = Number(rawItem.conversionValue) || 1
    const rawInStockUnit = rawUnit === rawItem.unit && rawItem.unit !== rawItem.usageUnit
    const rawAmountInUsageUnit = rawInStockUnit ? amount * rawConversion : amount

    // Hasil bisa diisi dalam satuan stok (mis. KG) atau satuan pakai (mis. G).
    const conversion = Number(prepared.conversionValue) || 1
    const resultInStockUnit = resultUnit === prepared.unit && prepared.unit !== prepared.usageUnit
    const resultUsageQtyNormalized = resultInStockUnit ? resultQty * conversion : resultQty

    if (rawItem.usageQty < rawAmountInUsageUnit) {
      return { success: false, message: "Stok raw stock tidak mencukupi." }
    }

    const movement = await applyStockMovement({
      itemId: rawItem._id,
      accountId,
      type: "out",
      amount: rawAmountInUsageUnit,
      source: `prepared:${prepared.name}`,
    })
    if (!movement.success) return { success: false, message: movement.message }

    const stock = await PreparedStock.findOneAndUpdate(
      { accountId, branchId: rawItem.branchId, preparedIngredientId: prepared._id },
      {
        $set: {
          name: prepared.name,
          stockUnit: prepared.unit,
          usageUnit: prepared.usageUnit,
          conversionValue: prepared.conversionValue,
          costPerUsageUnit: prepared.price,
        },
        $setOnInsert: { usageQty: 0, stockQty: 0 },
      },
      { new: true, upsert: true }
    )

    stock.usageQty = (Number(stock.usageQty) || 0) + resultUsageQtyNormalized
    stock.stockQty = stock.usageQty / (Number(stock.conversionValue) || 1)
    await stock.save()

    return { success: true, data: JSON.parse(JSON.stringify(stock)) }
  } catch (error: any) {
    return { success: false, message: error.message }
  }
}

/** Kurangi prepared stock (rusak/waste/penyesuaian). */
export async function reducePreparedStockAction(
  accountId: string,
  stockId: string,
  amount: number,
  reason?: string,
  unit?: string
) {
  try {
    const scope = await guardAdmin(accountId)
    if (!scope) return UNAUTHORIZED
    accountId = scope
    await connectToDatabase()

    const qty = Number(amount)
    if (!Number.isFinite(qty) || qty <= 0) {
      return { success: false, message: "Jumlah harus lebih dari 0." }
    }

    const stock = await PreparedStock.findOne({ _id: stockId, accountId })
    if (!stock) return { success: false, message: "Prepared stock tidak ditemukan." }

    // Pengurangan bisa diisi dalam satuan stok (mis. KG) atau satuan pakai (mis. G).
    const conversion = Number(stock.conversionValue) || 1
    const reduceInStockUnit = unit === stock.stockUnit && stock.stockUnit !== stock.usageUnit
    const qtyNormalized = reduceInStockUnit ? qty * conversion : qty
    if (stock.usageQty < qtyNormalized) return { success: false, message: "Stok prepared tidak mencukupi." }

    stock.usageQty -= qtyNormalized
    stock.stockQty = stock.usageQty / (Number(stock.conversionValue) || 1)
    await stock.save()

    return { success: true, data: JSON.parse(JSON.stringify(stock)) }
  } catch (error: any) {
    return { success: false, message: error.message }
  }
}
