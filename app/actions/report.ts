"use server"

import { connectToDatabase } from "@/lib/mongodb"
import Order from "@/model/order"
import { guardAdmin, guardBranch, UNAUTHORIZED } from "@/lib/action-guard"

export async function getReportDashboardDataAction(
  accountId: string,
  branchId: string,
  startDateStr: string,
  endDateStr: string
) {
  try {
    const scope = await guardBranch(accountId, branchId)
    if (!scope || !(await guardAdmin(accountId))) return UNAUTHORIZED
    accountId = scope.accountId
    branchId = scope.branchId

    await connectToDatabase()
    
    const startDate = new Date(startDateStr)
    startDate.setHours(0, 0, 0, 0)
    
    const endDate = new Date(endDateStr)
    endDate.setHours(23, 59, 59, 999)

    const matchQuery = {
      accountId,
      branchId,
      status: "completed",
      createdAt: { $gte: startDate, $lte: endDate }
    }

    // 1. Overall Summary
    const summaryAgg = await Order.aggregate([
      { $match: matchQuery },
      {
        $group: {
          _id: null,
          totalRevenue: { $sum: "$totalAmount" },
          totalOrders: { $sum: 1 },
          totalSubtotal: { $sum: "$subtotal" },
          totalDiscount: { $sum: "$totalDiscountAmount" },
          totalTax: { $sum: { $sum: "$taxes.amount" } },
          totalServiceCharge: { $sum: { $sum: "$serviceCharges.amount" } },
        }
      }
    ])

    const totalRevenue = summaryAgg.length > 0 ? summaryAgg[0].totalRevenue : 0
    const totalOrders = summaryAgg.length > 0 ? summaryAgg[0].totalOrders : 0
    const averageOrderValue = totalOrders > 0 ? totalRevenue / totalOrders : 0

    // Pajak dan service charge adalah titipan, bukan pendapatan bersih.
    const totalTax = summaryAgg.length > 0 ? summaryAgg[0].totalTax : 0
    const totalServiceCharge = summaryAgg.length > 0 ? summaryAgg[0].totalServiceCharge : 0
    const totalDiscount = summaryAgg.length > 0 ? summaryAgg[0].totalDiscount : 0
    const netRevenue = (summaryAgg.length > 0 ? summaryAgg[0].totalSubtotal : 0) - totalDiscount

    // 1b. Rincian metode pembayaran
    const paymentAgg = await Order.aggregate([
      { $match: matchQuery },
      { $unwind: "$payments" },
      {
        $group: {
          _id: "$payments.method",
          amount: { $sum: "$payments.amount" },
          count: { $sum: 1 }
        }
      },
      { $sort: { amount: -1 } }
    ])

    const paymentBreakdown = paymentAgg.map(item => ({
      method: item._id || "lainnya",
      amount: item.amount,
      count: item.count
    }))

    // 2. Revenue Trend (Daily)
    const trendAgg = await Order.aggregate([
      { $match: matchQuery },
      {
        $group: {
          _id: {
            $dateToString: { format: "%Y-%m-%d", date: "$createdAt", timezone: "Asia/Jakarta" } // Adjust timezone as needed
          },
          revenue: { $sum: "$totalAmount" },
          orders: { $sum: 1 }
        }
      },
      { $sort: { "_id": 1 } }
    ])

    const revenueTrend = trendAgg.map(item => ({
      date: item._id,
      revenue: item.revenue,
      orders: item.orders
    }))

    // 3. Top Selling Items
    const topItemsAgg = await Order.aggregate([
      { $match: matchQuery },
      { $unwind: "$items" },
      {
        $group: {
          _id: "$items.menuId",
          name: { $first: "$items.menuName" },
          totalQuantity: { $sum: "$items.quantity" },
          totalRevenue: { $sum: { $multiply: ["$items.price", "$items.quantity"] } }
        }
      },
      { $sort: { totalQuantity: -1 } },
      { $limit: 10 }
    ])

    const topItems = topItemsAgg.map(item => ({
      id: item._id,
      name: item.name,
      quantity: item.totalQuantity,
      revenue: item.totalRevenue
    }))

    return {
      success: true,
      data: {
        summary: {
          totalRevenue,
          totalOrders,
          averageOrderValue,
          netRevenue,
          totalTax,
          totalServiceCharge,
          totalDiscount
        },
        revenueTrend,
        topItems,
        paymentBreakdown
      }
    }
  } catch (error: unknown) {
    return { success: false, message: (error as Error).message }
  }
}

/**
 * Laporan PPN per periode: total pajak terkumpul dan rinciannya per tarif.
 * Pajak adalah titipan pelanggan, bukan pendapatan — laporan ini untuk setoran.
 */
export async function getTaxReportAction(
  accountId: string,
  branchId: string,
  startDateStr: string,
  endDateStr: string
) {
  try {
    const scope = await guardBranch(accountId, branchId)
    if (!scope || !(await guardAdmin(accountId))) return UNAUTHORIZED
    accountId = scope.accountId
    branchId = scope.branchId

    await connectToDatabase()

    const startDate = new Date(startDateStr)
    startDate.setHours(0, 0, 0, 0)
    const endDate = new Date(endDateStr)
    endDate.setHours(23, 59, 59, 999)

    const breakdownAgg = await Order.aggregate([
      {
        $match: {
          accountId,
          branchId: branchId,
          status: "completed",
          createdAt: { $gte: startDate, $lte: endDate },
        },
      },
      { $unwind: "$taxes" },
      {
        $group: {
          _id: "$taxes.name",
          amount: { $sum: "$taxes.amount" },
          orderCount: { $sum: 1 },
        },
      },
      { $sort: { amount: -1 } },
    ])

    const breakdown = breakdownAgg.map((row) => ({
      name: row._id || "Pajak",
      amount: row.amount,
      orderCount: row.orderCount,
    }))

    const totalTax = breakdown.reduce((sum, row) => sum + row.amount, 0)

    return { success: true, data: { totalTax, breakdown } }
  } catch (error: unknown) {
    return { success: false, message: (error as Error).message }
  }
}

/** Perbandingan performa semua cabang untuk periode yang sama. */
export async function getBranchComparisonAction(accountId: string, startDateStr: string, endDateStr: string) {
  try {
    const scope = await guardAdmin(accountId)
    if (!scope) return UNAUTHORIZED

    await connectToDatabase()

    const startDate = new Date(startDateStr)
    startDate.setHours(0, 0, 0, 0)
    const endDate = new Date(endDateStr)
    endDate.setHours(23, 59, 59, 999)

    const branchAgg = await Order.aggregate([
      {
        $match: {
          accountId,
          status: "completed",
          createdAt: { $gte: startDate, $lte: endDate },
        },
      },
      {
        $group: {
          _id: "$branchId",
          revenue: { $sum: "$totalAmount" },
          orders: { $sum: 1 },
        },
      },
      { $sort: { revenue: -1 } },
    ])

    const Branch = (await import("@/model/branch")).branch
    const branches = await Branch.find({ accountId }).select("name").lean()
    const nameById = new Map((branches as any[]).map((b) => [String(b._id), b.name]))

    const rows = branchAgg.map((row) => ({
      branchId: String(row._id),
      branchName: nameById.get(String(row._id)) || "Cabang tidak dikenal",
      revenue: row.revenue,
      orders: row.orders,
      averageOrderValue: row.orders > 0 ? row.revenue / row.orders : 0,
    }))

    return { success: true, data: { rows } }
  } catch (error: unknown) {
    return { success: false, message: (error as Error).message }
  }
}
export async function getProfitReportAction(
  accountId: string,
  branchId: string,
  startDateStr: string,
  endDateStr: string
) {
  try {
    const scope = await guardBranch(accountId, branchId)
    if (!scope || !(await guardAdmin(accountId))) return UNAUTHORIZED
    accountId = scope.accountId
    branchId = scope.branchId

    await connectToDatabase()

    const Menu = (await import("@/model/menu")).default
    const Recipe = (await import("@/model/recipe")).default
    const { inventoryItem } = await import("@/model/inventory-item")

    const startDate = new Date(startDateStr)
    startDate.setHours(0, 0, 0, 0)
    const endDate = new Date(endDateStr)
    endDate.setHours(23, 59, 59, 999)

    const orders = await Order.find({
      accountId,
      branchId,
      status: { $in: ["completed", "refunded"] },
      createdAt: { $gte: startDate, $lte: endDate },
    }).lean()

    const menus = await Menu.find({ accountId, branchId }).lean()
    const menuById = new Map((menus as any[]).map((m) => [String(m._id), m]))
    const recipeIds = [...new Set((menus as any[]).map((m) => m.recipeId).filter(Boolean).map(String))]
    const recipes = await Recipe.find({ _id: { $in: recipeIds }, accountId, branchId }).lean()
    const recipeById = new Map((recipes as any[]).map((r) => [String(r._id), r]))
    const inventory = await inventoryItem.find({ accountId, branchId }).lean()
    const costById = new Map((inventory as any[]).map((i) => [String(i._id), Number(i.costPerUsageUnit) || 0]))

    const missingCost: { name: string }[] = []
    const missingCostIds = new Set<string>()

    let revenue = 0
    let hpp = 0
    let refunded = 0

    for (const order of orders as any[]) {
      refunded += (order.refunds || []).reduce((sum: number, r: any) => sum + (r.amount || 0), 0)
      if (order.status !== "completed") continue
      revenue += order.totalAmount || 0

      for (const item of order.items || []) {
        const menu: any = menuById.get(String(item.menuId))
        if (!menu || !menu.recipeId) continue
        const recipe: any = recipeById.get(String(menu.recipeId))
        if (!recipe) continue

        let itemCost = 0
        for (const ingredient of recipe.ingredients || []) {
          const invId = String(ingredient.inventoryItemId)
          const unitCost = costById.get(invId) || 0
          if (unitCost === 0 && !missingCostIds.has(invId)) {
            missingCostIds.add(invId)
            const inv: any = (inventory as any[]).find((i) => String(i._id) === invId)
            missingCost.push({ name: inv?.name || invId })
          }
          itemCost += (Number(ingredient.quantity) || 0) * unitCost
        }
        hpp += itemCost * (item.quantity || 0)
      }
    }

    const grossProfit = revenue - hpp
    const margin = revenue > 0 ? (grossProfit / revenue) * 100 : 0

    return {
      success: true,
      data: {
        revenue,
        refunded,
        hpp: Math.round(hpp),
        grossProfit: Math.round(grossProfit),
        marginPercentage: Math.round(margin * 10) / 10,
        orderCount: orders.length,
        missingCost,
        costComplete: missingCost.length === 0,
      },
    }
  } catch (error: unknown) {
    return { success: false, message: (error as Error).message }
  }
}
