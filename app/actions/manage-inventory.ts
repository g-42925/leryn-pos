"use server"

import { connectToDatabase } from "@/lib/mongodb"
import { inventoryType } from "@/model/inventory-type"
import { inventoryItem } from "@/model/inventory-item"
import { inventoryBatch } from "@/model/inventory-batch"
import { inventoryTransaction } from "@/model/inventory-transaction"
import { guardAdmin, guardRead, UNAUTHORIZED } from "@/lib/action-guard"

export async function getInventoryTypesAction(accountId: string) {
  const scope = await guardRead(accountId)
  if (!scope) return []
  accountId = scope
  await connectToDatabase()
  const types = await inventoryType.find({ accountId }).sort({ createdAt: -1 }).lean()
  return JSON.parse(JSON.stringify(types))
}

export async function addInventoryTypeAction(accountId: string, name: string) {
  try {
    const scope = await guardAdmin(accountId)
    if (!scope) return UNAUTHORIZED
    accountId = scope

    await connectToDatabase()
    const newType = await inventoryType.create({ accountId, name })
    return { success: true, data: JSON.parse(JSON.stringify(newType)) }
  } catch (error: any) {
    return { success: false, message: error.message }
  }
}

export async function getInventoryItemsAction(typeId: string, accountId: string) {
  const scope = await guardRead(accountId)
  if (!scope) return { success: false, message: UNAUTHORIZED.message }
  accountId = scope
  await connectToDatabase()
  const type = await inventoryType.findOne({ _id: typeId, accountId }).lean()
  if (!type) {
    return { success: false, message: "Jenis inventory tidak ditemukan" }
  }

  const items = await inventoryItem.find({ inventoryTypeId: typeId, accountId }).sort({ createdAt: -1 }).lean()

  return {
    success: true,
    type: JSON.parse(JSON.stringify(type)),
    items: JSON.parse(JSON.stringify(items))
  }
}

import { PREDEFINED_CONVERSIONS } from "@/lib/unit-conversions"

export async function addInventoryItemAction(
  typeId: string, 
  accountId: string, 
  name: string, 
  stockUnit: string, 
  branchId: string, 
  hasExpiry: boolean,
  isContinuousWeight: boolean,
  costPerUsageUnit: number = 0
) {
  try {
    const scope = await guardAdmin(accountId)
    if (!scope) return UNAUTHORIZED
    accountId = scope

    await connectToDatabase()

    let usageUnit = stockUnit;
    let conversionValue = 1;

    if (isContinuousWeight) {
      const conversionData = PREDEFINED_CONVERSIONS[stockUnit]
      if (!conversionData) {
        return { success: false, message: "Satuan unit konversi tidak valid" }
      }
      usageUnit = conversionData.usageUnit
      conversionValue = conversionData.factor
    }

    const newItem = await inventoryItem.create({ 
      inventoryTypeId: typeId, 
      accountId, 
      branchId, 
      name, 
      stockUnit, 
      usageUnit, 
      conversionValue, 
      hasExpiry, 
      isContinuousWeight, 
      costPerUsageUnit: Math.max(0, Number(costPerUsageUnit) || 0), 
      stockQty: 0, 
      usageQty: 0 
    })
    return { success: true, data: JSON.parse(JSON.stringify(newItem)) }
  } catch (error: any) {
    return { success: false, message: error.message }
  }
}

export async function updateInventoryItemCostAction(itemId: string, accountId: string, costPerUsageUnit: number) {
  try {
    const scope = await guardAdmin(accountId)
    if (!scope) return UNAUTHORIZED
    accountId = scope

    const cost = Number(costPerUsageUnit)
    if (!Number.isFinite(cost) || cost < 0) {
      return { success: false, message: "Harga pokok harus berupa angka 0 atau lebih." }
    }

    await connectToDatabase()
    const updated = await inventoryItem.findOneAndUpdate(
      { _id: itemId, accountId },
      { costPerUsageUnit: cost },
      { new: true }
    )
    if (!updated) return { success: false, message: "Item tidak ditemukan." }
    return { success: true, data: JSON.parse(JSON.stringify(updated)) }
  } catch (error: any) {
    return { success: false, message: error.message }
  }
}

export async function updateStockAction(itemId: string, accountId: string, type: 'in' | 'out', amount: number, expirationDateStr?: string, source?: string, isEditable: boolean = true) {
  try {
    const scope = await guardAdmin(accountId)
    if (!scope) return UNAUTHORIZED
    accountId = scope

    await connectToDatabase()

    if (amount <= 0) return { success: false, message: "Jumlah harus lebih dari 0" }

    const item = await inventoryItem.findOne({ _id: itemId, accountId })
    if (!item) return { success: false, message: "Item tidak ditemukan" }

    if (type === 'out' && item.usageQty < amount) {
      return { success: false, message: "Stock tidak mencukupi" }
    }

    let createdBatch = null;

    if (item.hasExpiry === false) {
      // No-expiry item: skip batching, directly update usageQty
      if (type === 'in') {
        if (!source) return { success: false, message: "Sumber penerimaan wajib diisi untuk stok masuk" };
        const usageAmount = amount * item.conversionValue;
        item.usageQty += usageAmount;
      } else {
        item.usageQty -= amount;
      }
    } else {
      // Has expiry: use FEFO batching system
      if (type === 'in') {
        if (!source) return { success: false, message: "Sumber penerimaan wajib diisi untuk stok masuk" };
        const usageAmount = amount * item.conversionValue;
        item.usageQty += usageAmount;
        
        // Create new batch
        const batchNumber = `BATCH-${new Date().getTime().toString().slice(-6)}-${Math.floor(Math.random() * 1000)}`;
        const expirationDate = expirationDateStr ? new Date(expirationDateStr) : null;
        
        createdBatch = await inventoryBatch.create({
          inventoryItemId: item._id,
          accountId,
          branchId: item.branchId,
          batchNumber,
          expirationDate,
          initialUsageQty: usageAmount,
          currentUsageQty: usageAmount,
          status: 'active'
        });
        
      } else {
        // Stock Out - FEFO Strategy
        let remainingAmount = amount;
        
        // Fetch all active batches for this item
        const activeBatches = await inventoryBatch.find({
          inventoryItemId: item._id,
          accountId,
          status: 'active'
        }).lean();
        
        // Sort batches: closest expiration first, nulls at the end
        activeBatches.sort((a, b) => {
          if (!a.expirationDate && !b.expirationDate) return 0;
          if (!a.expirationDate) return 1;
          if (!b.expirationDate) return -1;
          return new Date(a.expirationDate).getTime() - new Date(b.expirationDate).getTime();
        });

        // Deduct from batches
        for (const batch of activeBatches) {
          if (remainingAmount <= 0) break;
          
          const deductAmount = Math.min(batch.currentUsageQty, remainingAmount);
          remainingAmount -= deductAmount;
          
          const newUsageQty = batch.currentUsageQty - deductAmount;
          await inventoryBatch.updateOne(
            { _id: batch._id },
            { 
              $set: { 
                currentUsageQty: newUsageQty,
                status: newUsageQty <= 0 ? 'depleted' : 'active'
              } 
            }
          );
        }
        
        // If there's still remaining amount, it means we don't have enough in batches. 
        // (This could happen for items created before batching system was introduced)
        // We still reduce the total item usageQty.
        item.usageQty -= amount;
      }
    }
    
    item.stockQty = item.usageQty / item.conversionValue
    
    await item.save()

    // Log the transaction
    await inventoryTransaction.create({
      inventoryItemId: item._id,
      inventoryBatchId: createdBatch ? createdBatch._id : null,
      accountId,
      branchId: item.branchId,
      type,
      amount,
      source: source || null,
      isEditable
    });

    return { success: true, data: JSON.parse(JSON.stringify(item)) }
  }
  catch (error: any) {
    return { success: false, message: error.message }
  }
}

export async function getInventoryBatchesAction(itemId: string, accountId: string) {
  try {
    const scope = await guardRead(accountId)
    if (!scope) return { ...UNAUTHORIZED, data: [] }
    accountId = scope

    await connectToDatabase()
    const batches = await inventoryBatch.find({ inventoryItemId: itemId, accountId, status: 'active' }).sort({ createdAt: -1 }).lean()
    
    // Format dates and prepare for frontend
    return { success: true, data: JSON.parse(JSON.stringify(batches)) }
  } catch (error: any) {
    return { success: false, message: error.message }
  }
}

/** Atur batas minimum stok (dalam usageUnit) untuk peringatan stok menipis. */
export async function setReorderPointAction(itemId: string, accountId: string, reorderPoint: number) {
  try {
    const scope = await guardAdmin(accountId)
    if (!scope) return UNAUTHORIZED

    const value = Math.max(0, Number(reorderPoint) || 0)

    await connectToDatabase()
    const result = await inventoryItem.updateOne(
      { _id: itemId, accountId: scope },
      { $set: { reorderPoint: value } }
    )
    if (result.matchedCount === 0) return { success: false, message: "Bahan tidak ditemukan." }

    return { success: true, data: { reorderPoint: value } }
  } catch (error: any) {
    return { success: false, message: error.message }
  }
}

/** Bahan yang stoknya sudah menyentuh atau di bawah batas minimum. */
export async function getLowStockItemsAction(accountId: string, branchId?: string) {
  try {
    const scope = await guardAdmin(accountId)
    if (!scope) return { ...UNAUTHORIZED, data: [] }

    await connectToDatabase()
    const filter: Record<string, unknown> = {
      accountId: scope,
      reorderPoint: { $gt: 0 },
      $expr: { $lte: ["$usageQty", "$reorderPoint"] },
    }
    if (branchId) filter.branchId = branchId

    const items = await inventoryItem.find(filter).sort({ usageQty: 1 }).limit(20).lean()

    return { success: true, data: JSON.parse(JSON.stringify(items)) }
  } catch (error: any) {
    return { success: false, message: error.message, data: [] }
  }
}
