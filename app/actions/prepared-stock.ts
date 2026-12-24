"use server"

import { connectToDatabase } from "@/lib/mongodb"
import PreparedStock from "@/model/prepared-stock"
import PreparedIngredient from "@/model/prepared-ingredient"
import { inventoryItem } from "@/model/inventory-item"
import Branch from "@/model/branch"
import { guardAdmin, guardRead, UNAUTHORIZED } from "@/lib/action-guard"
import { resolveAdminScope } from "@/lib/auth"
import { applyStockMovement } from "@/lib/inventory"
import { computePreparedYieldQty } from "@/lib/prepared-ingredient"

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

    const stocks: any[] = await PreparedStock.find(filter)
      .populate({ path: "branchId", model: Branch, select: "name" })
      .sort({ name: 1 })
      .lean()

    // Info raw stock acuan tiap prepared stock (untuk fitur undo ke raw stock).
    const ingredientIds = stocks.map((s) => s.preparedIngredientId).filter(Boolean)
    const ingredients: any[] = ingredientIds.length
      ? await PreparedIngredient.find({ accountId, _id: { $in: ingredientIds } }).lean()
      : []
    const ingredientById = new Map(ingredients.map((p) => [String(p._id), p]))
    const sourcePurchaseItemIds = ingredients.map((p) => p.sourcePurchaseItemId).filter(Boolean)
    const rawItems: any[] = sourcePurchaseItemIds.length
      ? await inventoryItem.find({ accountId, purchaseItemId: { $in: sourcePurchaseItemIds } }).lean()
      : []
    const rawKey = (branchId: unknown, purchaseItemId: unknown) => `${branchId}:${purchaseItemId}`

    const data = stocks.map((s) => {
      const branchId = s.branchId && typeof s.branchId === "object" ? s.branchId._id : s.branchId
      const prepared = ingredientById.get(String(s.preparedIngredientId))
      const rawItem = prepared?.sourcePurchaseItemId
        ? rawItems.find((r) => rawKey(r.branchId, r.purchaseItemId) === rawKey(branchId, prepared.sourcePurchaseItemId))
        : null
      return {
        ...s,
        sourceRawStock: rawItem
          ? {
              _id: String(rawItem._id),
              name: rawItem.name,
              stockUnit: rawItem.stockUnit,
              usageUnit: rawItem.usageUnit,
              conversionValue: Number(rawItem.conversionValue) || 1,
              yieldPercent: Number(prepared?.yieldPercent) > 0 ? Number(prepared.yieldPercent) : 100,
            }
          : null,
      }
    })

    return { success: true, data: JSON.parse(JSON.stringify(data)) }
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
  rawUnit?: string,
  resultUsageQty?: number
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

    // Jumlah raw bisa diisi dalam satuan stok (mis. KG) atau satuan pakai (mis. G).
    const rawConversion = Number(rawItem.conversionValue) || 1
    const rawStockUnit = rawItem.stockUnit || rawItem.unit
    const rawInStockUnit = rawUnit === rawStockUnit && rawStockUnit !== rawItem.usageUnit
    const rawAmountInUsageUnit = rawInStockUnit ? amount * rawConversion : amount

    // Hasil prepared stock mengikuti yield prepared ingredient:
    // 1 KG beras (1000 G) dengan yield 200% = 2000 G nasi.
    const resultUsageQtyNormalized = resultUsageQty === undefined
      ? computePreparedYieldQty(rawAmountInUsageUnit, prepared.yieldPercent)
      : Number(resultUsageQty)
    if (!Number.isFinite(resultUsageQtyNormalized) || resultUsageQtyNormalized <= 0) {
      return { success: false, message: "Hasil prepared stock harus lebih dari 0." }
    }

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

/**
 * Undo konversi: kembalikan sebagian raw stock yang tidak jadi dipakai,
 * mengurangi prepared stock sebesar hasil yield dari raw tersebut.
 */
export async function undoPreparedStockToRawAction(
  accountId: string,
  stockId: string,
  rawAmount: number,
  rawUnit?: string,
  reason?: string
) {
  try {
    const scope = await guardAdmin(accountId)
    if (!scope) return UNAUTHORIZED
    accountId = scope
    await connectToDatabase()

    const amount = Number(rawAmount)
    if (!Number.isFinite(amount) || amount <= 0) {
      return { success: false, message: "Jumlah raw stock harus lebih dari 0." }
    }

    const stock = await PreparedStock.findOne({ _id: stockId, accountId })
    if (!stock) return { success: false, message: "Prepared stock tidak ditemukan." }

    const session = await resolveAdminScope(accountId)
    if (session && session.role !== "superadmin" && session.branchId && String(stock.branchId) !== String(session.branchId)) {
      return { success: false, message: "Prepared stock berada di cabang lain." }
    }

    const prepared: any = await PreparedIngredient.findOne({ _id: stock.preparedIngredientId, accountId }).lean()
    if (!prepared) return { success: false, message: "Prepared ingredient tidak ditemukan." }
    if (!prepared.sourcePurchaseItemId) {
      return { success: false, message: "Prepared ingredient tidak memiliki raw stock acuan." }
    }

    const rawItem = await inventoryItem.findOne({
      accountId,
      branchId: stock.branchId,
      purchaseItemId: prepared.sourcePurchaseItemId,
    })
    if (!rawItem) return { success: false, message: "Item raw stock acuan tidak ditemukan di cabang ini." }

    const rawConversion = Number(rawItem.conversionValue) || 1
    const rawStockUnit = rawItem.stockUnit || rawItem.unit
    const rawInStockUnit = rawUnit === rawStockUnit && rawStockUnit !== rawItem.usageUnit
    const rawAmountInUsageUnit = rawInStockUnit ? amount * rawConversion : amount
    const rawAmountInStockUnit = rawAmountInUsageUnit / rawConversion

    const yieldPercent = Number(prepared.yieldPercent) > 0 ? Number(prepared.yieldPercent) : 100
    const preparedDeduct = computePreparedYieldQty(rawAmountInUsageUnit, yieldPercent)
    if (!Number.isFinite(preparedDeduct) || preparedDeduct <= 0) {
      return { success: false, message: "Jumlah prepared stock yang dikembalikan tidak valid." }
    }
    if (Number(stock.usageQty) < preparedDeduct) {
      return {
        success: false,
        message: `Stok prepared tidak mencukupi untuk undo ${amount} ${rawInStockUnit ? rawStockUnit : rawItem.usageUnit} raw stock.`,
      }
    }

    const conversion = Number(stock.conversionValue) || 1
    const updated = await PreparedStock.findOneAndUpdate(
      { _id: stock._id, accountId, usageQty: { $gte: preparedDeduct } },
      { $inc: { usageQty: -preparedDeduct } },
      { new: true }
    )
    if (!updated) return { success: false, message: "Stok prepared tidak mencukupi." }
    updated.stockQty = (Number(updated.usageQty) || 0) / conversion
    await updated.save()

    const source = `undo-prepared:${prepared.name}${reason?.trim() ? ` (${reason.trim()})` : ""}`
    const movement = await applyStockMovement({
      itemId: String(rawItem._id),
      accountId,
      type: "in",
      amount: rawAmountInStockUnit,
      source,
      isEditable: false,
    })
    if (!movement.success) {
      await PreparedStock.updateOne(
        { _id: stock._id, accountId },
        { $inc: { usageQty: preparedDeduct } }
      )
      const reverted = await PreparedStock.findOne({ _id: stock._id, accountId })
      if (reverted) {
        reverted.stockQty = (Number(reverted.usageQty) || 0) / conversion
        await reverted.save()
      }
      return { success: false, message: movement.message }
    }

    return {
      success: true,
      data: JSON.parse(JSON.stringify(updated)),
      message: `${amount} ${rawInStockUnit ? rawStockUnit : rawItem.usageUnit} raw stock dikembalikan.`,
    }
  } catch (error: any) {
    return { success: false, message: error.message }
  }
}

/** Tandai apakah prepared stock tersedia sebagai additional menu di cabangnya. */
export async function setPreparedStockAdditionalAvailabilityAction(stockId: string, accountId: string, available: boolean) {
  try {
    const scope = await guardAdmin(accountId)
    if (!scope) return UNAUTHORIZED
    accountId = scope
    await connectToDatabase()

    const stock = await PreparedStock.findOne({ _id: stockId, accountId })
    if (!stock) return { success: false, message: "Prepared stock tidak ditemukan." }

    const session = await resolveAdminScope(accountId)
    if (session && session.role !== "superadmin" && session.branchId && String(stock.branchId) !== String(session.branchId)) {
      return { success: false, message: "Prepared stock berada di cabang lain." }
    }

    stock.availableAsAdditional = Boolean(available)
    await stock.save()
    return { success: true, data: { availableAsAdditional: stock.availableAsAdditional } }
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
