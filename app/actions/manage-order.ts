"use server"

import { connectToDatabase } from "@/lib/mongodb"
import Order from "@/model/order"
import Menu from "@/model/menu"
import Recipe from "@/model/recipe"
import { inventoryItem } from "@/model/inventory-item"
import { applyStockMovement } from "@/lib/inventory"
import { guardBranch, guardRead, UNAUTHORIZED } from "@/lib/action-guard"

export async function getOrdersByStatusAction(
  accountId: string,
  branchId: string,
  status: "draft" | "active" | "completed"
) {
  try {
    const scope = await guardBranch(accountId, branchId)
    if (!scope) return { ...UNAUTHORIZED, data: [] }
    accountId = scope.accountId
    branchId = scope.branchId

    await connectToDatabase()

    const orders = await Order.aggregate([
      { $match: { accountId, branchId, status } },
      {
        $lookup: {
          from: "staff",
          let: { sId: { $toObjectId: "$staffId" } },
          pipeline: [{ $match: { $expr: { $eq: ["$_id", "$$sId"] } } }],
          as: "staffData",
        },
      },
      {
        $addFields: {
          staffName: { $arrayElemAt: ["$staffData.name", 0] },
        },
      },
      { $project: { staffData: 0 } },
      { $sort: { createdAt: -1 } },
    ])

    return { success: true, data: JSON.parse(JSON.stringify(orders)) }
  } catch (error: unknown) {
    return { success: false, message: (error as Error).message, data: [] }
  }
}

export async function createOrderAction(
  accountId: string,
  branchId: string,
  staffId: string,
  tableId: string,
  tableName: string,
  tableAreaId: string,
  orderType: "dine-in" | "take-away",
  notes: string
) {
  try {
    const scope = await guardBranch(accountId, branchId)
    if (!scope) return UNAUTHORIZED
    accountId = scope.accountId
    branchId = scope.branchId

    await connectToDatabase()
    const newOrder = await Order.create({
      accountId,
      branchId,
      staffId,
      tableId,
      tableName,
      tableAreaId,
      orderType,
      notes,
      status: "draft",
      items: [],
      totalAmount: 0,
    })
    return { success: true, data: JSON.parse(JSON.stringify(newOrder)) }
  } catch (error: unknown) {
    return { success: false, message: (error as Error).message }
  }
}

export async function updateOrderStatusAction(
  orderId: string,
  accountId: string,
  status: "draft" | "active" | "completed"
) {
  try {
    if (!(await guardRead(accountId))) return UNAUTHORIZED
    await connectToDatabase()
    const order = await Order.findOne({ _id: orderId, accountId })
    if (!order) return { success: false, message: "Order tidak ditemukan." }

    const oldStatus = order.status;

    // Handle inventory deductions when transitioning from draft to active
    if (oldStatus === "draft" && status === "active") {
      const orderItems = order.items;
      if (orderItems && orderItems.length > 0) {
        // Find menus
        const menuIds = orderItems.map((item: any) => item.menuId);
        const menus = await Menu.find({ _id: { $in: menuIds }, accountId }).lean();

        // Find recipes
        const recipeIds = menus.map(m => m.recipeId).filter(Boolean);
        const recipes = await Recipe.find({ _id: { $in: recipeIds }, accountId }).lean();

        // Calculate total ingredients required
        const requiredIngredients = new Map<string, number>();
        for (const orderItem of orderItems) {
          const menu = menus.find(m => m._id.toString() === orderItem.menuId.toString());
          if (menu && menu.recipeId) {
            const recipe = recipes.find(r => r._id.toString() === menu.recipeId.toString());
            if (recipe && recipe.ingredients) {
              for (const ing of recipe.ingredients) {
                const invId = ing.inventoryItemId.toString();
                const qtyNeeded = ing.quantity * orderItem.quantity;
                requiredIngredients.set(invId, (requiredIngredients.get(invId) || 0) + qtyNeeded);
              }
            }
          }
        }

        // Check if stock is sufficient for all ingredients
        for (const [invId, qtyNeeded] of requiredIngredients.entries()) {
          const item = await inventoryItem.findOne({ _id: invId, accountId }).lean();
          if (!item) {
            return { success: false, message: "Item inventory tidak ditemukan untuk proses order." };
          }
          if (item.usageQty < qtyNeeded) {
            return { success: false, message: `Stok tidak mencukupi untuk item: ${item.name}` };
          }
        }

        // Proceed to deduct stock
        for (const [invId, qtyNeeded] of requiredIngredients.entries()) {
          const result = await applyStockMovement({
            itemId: invId,
            accountId,
            type: "out",
            amount: Number(qtyNeeded),
            source: "penjualan",
            isEditable: false,
          });
          if (!result.success) {
            return { success: false, message: `Gagal memotong stok: ${result.message}` };
          }
        }
      }
    }

    // Update order status
    order.status = status;
    await order.save();

    return { success: true, data: JSON.parse(JSON.stringify(order)) }
  } catch (error: unknown) {
    return { success: false, message: (error as Error).message }
  }
}

export async function deleteOrderAction(orderId: string, accountId: string) {
  try {
    if (!(await guardRead(accountId))) return UNAUTHORIZED
    await connectToDatabase()
    const deleted = await Order.findOneAndDelete({ _id: orderId, accountId, status: "draft" })
    if (!deleted) return { success: false, message: "Order tidak ditemukan atau bukan draft." }
    return { success: true }
  } catch (error: unknown) {
    return { success: false, message: (error as Error).message }
  }
}

export async function addOrderItemAction(
  orderId: string,
  accountId: string,
  item: {
    menuId: string
    menuName: string
    quantity: number
    price: number
    notes?: string
  }
) {
  try {
    if (!(await guardRead(accountId))) return UNAUTHORIZED
    await connectToDatabase()
    const order = await Order.findOne({ _id: orderId, accountId })
    if (!order) return { success: false, message: "Order tidak ditemukan." }

    order.items.push(item)
    order.totalAmount = order.items.reduce(
      (sum: number, i: { price: number; quantity: number }) => sum + i.price * i.quantity,
      0
    )
    await order.save()
    return { success: true, data: JSON.parse(JSON.stringify(order)) }
  } catch (error: unknown) {
    return { success: false, message: (error as Error).message }
  }
}
