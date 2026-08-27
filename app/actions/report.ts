"use server"

import { connectToDatabase } from "@/lib/mongodb"
import Order from "@/model/order"
import mongoose from "mongoose"

export async function getReportDashboardDataAction(
  accountId: string,
  branchId: string,
  startDateStr: string,
  endDateStr: string
) {
  try {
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
          totalOrders: { $sum: 1 }
        }
      }
    ])

    const totalRevenue = summaryAgg.length > 0 ? summaryAgg[0].totalRevenue : 0
    const totalOrders = summaryAgg.length > 0 ? summaryAgg[0].totalOrders : 0
    const averageOrderValue = totalOrders > 0 ? totalRevenue / totalOrders : 0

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
        summary: { totalRevenue, totalOrders, averageOrderValue },
        revenueTrend,
        topItems
      }
    }
  } catch (error: unknown) {
    return { success: false, message: (error as Error).message }
  }
}
