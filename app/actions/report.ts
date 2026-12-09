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
