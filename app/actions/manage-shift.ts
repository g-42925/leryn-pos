"use server"

import { connectToDatabase } from "@/lib/mongodb"
import Shift from "@/model/shift"
import { getStaffSession as getVerifiedStaffSession } from "@/lib/auth"

/**
 * Helper: Ambil session token kasir
 */
async function getStaffSession() {
  const session = await getVerifiedStaffSession()
  if (!session || !session.branchId) return null
  return { staffId: session.sub, branchId: session.branchId, accountId: session.accountId }
}

/**
 * Cek apakah kasir punya shift yang sedang terbuka.
 * Return: shift document jika ada, atau null.
 */
export async function getActiveShiftAction() {
  try {
    const session = await getStaffSession()
    if (!session) return { success: false, message: "Sesi tidak valid." }

    await connectToDatabase()
    const { staffId, branchId, accountId } = session

    const shift = await Shift.findOne({
      accountId,
      branchId,
      staffId,
      status: "open",
    }).lean()

    return { success: true, data: shift ? JSON.parse(JSON.stringify(shift)) : null }
  } catch (error: any) {
    return { success: false, message: error.message }
  }
}

/**
 * Ambil semua shift yang sedang aktif di cabang ini (untuk waitress memilih shift)
 */
export async function getActiveShiftsForBranchAction(accountId: string, branchId: string) {
  try {
    await connectToDatabase()
    
    // Populate staff details so we can show cashier name
    const shifts = await Shift.find({
      accountId,
      branchId,
      status: "open",
    }).lean()

    // Since we don't have populate setup easily if staff is another collection, we can just return it.
    // Or we can manually look up staff names if needed. Let's just return shifts for now.
    return { success: true, data: JSON.parse(JSON.stringify(shifts)) }
  } catch (error: any) {
    return { success: false, message: error.message }
  }
}

/**
 * Buka shift baru dengan saldo awal (startingCash).
 */
export async function openShiftAction(startingCash: number) {
  try {
    const session = await getStaffSession()
    if (!session) return { success: false, message: "Sesi tidak valid." }

    await connectToDatabase()
    const { staffId, branchId, accountId } = session

    // Cek apakah sudah ada shift terbuka
    const existingShift = await Shift.findOne({ accountId, branchId, staffId, status: "open" })
    if (existingShift) {
      return { success: false, message: "Anda sudah memiliki shift yang sedang terbuka." }
    }

    const newShift = await Shift.create({
      accountId,
      branchId,
      staffId,
      startingCash,
      expectedCash: startingCash,
      status: "open",
    })

    return { success: true, data: JSON.parse(JSON.stringify(newShift)) }
  } catch (error: any) {
    return { success: false, message: error.message }
  }
}

/**
 * Catat transaksi kas kecil (Cash In / Cash Out) selama shift berlangsung.
 */
export async function addCashDrawerTransactionAction(
  shiftId: string,
  type: "in" | "out",
  amount: number,
  reason: string
) {
  try {
    const session = await getStaffSession()
    if (!session) return { success: false, message: "Sesi tidak valid." }

    await connectToDatabase()

    const shift = await Shift.findOne({
      _id: shiftId,
      accountId: session.accountId,
      branchId: session.branchId,
      staffId: session.staffId,
      status: "open",
    })
    if (!shift) return { success: false, message: "Shift aktif tidak ditemukan." }

    // Tambahkan transaksi ke history
    shift.cashDrawerTransactions.push({ type, amount, reason })

    // Update expectedCash
    if (type === "in") {
      shift.expectedCash += amount
    } else {
      shift.expectedCash -= amount
    }

    await shift.save()
    return { success: true }
  } catch (error: any) {
    return { success: false, message: error.message }
  }
}

/**
 * Tutup shift: kasir memasukkan saldo aktual di laci,
 * sistem menghitung selisihnya.
 */
export async function closeShiftAction(shiftId: string, actualCash: number) {
  try {
    const session = await getStaffSession()
    if (!session) return { success: false, message: "Sesi tidak valid." }

    await connectToDatabase()

    const shift = await Shift.findOne({
      _id: shiftId,
      accountId: session.accountId,
      branchId: session.branchId,
      staffId: session.staffId,
      status: "open",
    })
    if (!shift) return { success: false, message: "Shift aktif tidak ditemukan." }

    shift.actualCash = actualCash
    shift.difference = actualCash - shift.expectedCash
    shift.status = "closed"
    shift.closedAt = new Date()

    // ─── Generate Shift Summary ──────────────────────────────────────────────
    try {
      const Order = (await import("@/model/order")).default
      
      const orders = await Order.find({
        accountId: shift.accountId,
        branchId: shift.branchId,
        status: { $in: ["completed", "partially_paid", "refunded"] },
        "payments.createdAt": { $gte: shift.openedAt, $lte: shift.closedAt },
      }).lean()

      const paymentBreakdown: Record<string, number> = {}
      let totalOrderRevenue = 0
      const orderDetails = []
      let orderCount = 0

      for (const order of orders as any[]) {
        const shiftPayments = (order.payments || []).filter(
          (p: any) =>
            p.createdAt &&
            new Date(p.createdAt) >= new Date(shift.openedAt) &&
            new Date(p.createdAt) <= new Date(shift.closedAt)
        )
        if (shiftPayments.length === 0) continue
        orderCount++
        orderDetails.push({
          orderId: order._id.toString(),
          receiptNumber: order._id.toString().slice(-6).toUpperCase(),
          totalAmount: order.totalAmount,
          status: order.status,
          payments: shiftPayments,
          itemsCount: order.items?.length || 0,
        })
        for (const payment of shiftPayments) {
          const method: string = payment.method || "other"
          paymentBreakdown[method] = (paymentBreakdown[method] || 0) + payment.amount
          totalOrderRevenue += payment.amount
        }
      }

      shift.shiftSummary = {
        orderCount,
        totalRevenue: totalOrderRevenue,
        paymentBreakdown,
        orders: orderDetails,
        cashIn: shift.cashDrawerTransactions.filter((t: any) => t.type === "in").reduce((a: number, b: any) => a + b.amount, 0),
        cashOut: shift.cashDrawerTransactions.filter((t: any) => t.type === "out").reduce((a: number, b: any) => a + b.amount, 0),
        expectedCash: shift.expectedCash,
        actualCash: shift.actualCash,
        difference: shift.difference,
        closedByStaffId: shift.staffId,
      }
    } catch (summaryError) {
      console.error("Error generating shift summary:", summaryError)
      // Continue saving shift even if summary fails
    }

    await shift.save()
    return { success: true, data: JSON.parse(JSON.stringify(shift)) }
  } catch (error: any) {
    return { success: false, message: error.message }
  }
}

/**
 * Ambil riwayat shift (yang sudah ditutup) untuk laporan.
 */
export async function getShiftHistoryAction(limit: number = 10) {
  try {
    const session = await getStaffSession()
    if (!session) return { success: false, message: "Sesi tidak valid." }

    await connectToDatabase()
    const { staffId, branchId, accountId } = session

    const shifts = await Shift.find({
      accountId,
      branchId,
      staffId,
      status: "closed",
    })
      .sort({ closedAt: -1 })
      .limit(limit)
      .lean()

    return { success: true, data: JSON.parse(JSON.stringify(shifts)) }
  } catch (error: any) {
    return { success: false, message: error.message }
  }
}

/**
 * Ambil ringkasan lengkap shift (untuk rekonsiliasi End of Day).
 * Menggabungkan data shift + data order yang terjadi selama shift.
 */
export async function getShiftSummaryAction(shiftId: string) {
  try {
    const session = await getStaffSession()
    if (!session) return { success: false, message: "Sesi tidak valid." }

    await connectToDatabase()
    const { branchId, accountId } = session

    const shift = await Shift.findOne({ _id: shiftId, accountId, branchId }).lean()
    if (!shift) return { success: false, message: "Shift tidak ditemukan." }

    // Dynamically import Order to avoid circular dep
    const Order = (await import("@/model/order")).default

    const shiftDoc = shift as any
    const openedAt = new Date(shiftDoc.openedAt)
    const closedAt = shiftDoc.closedAt ? new Date(shiftDoc.closedAt) : new Date()

    // Ambil semua order yang selesai selama shift ini
    const orders = await Order.find({
      accountId,
      branchId,
      status: { $in: ["completed", "partially_paid"] },
      updatedAt: { $gte: openedAt, $lte: closedAt },
    }).lean()

    // Breakdown per metode pembayaran
    const paymentBreakdown: Record<string, number> = {}
    let totalOrderRevenue = 0

    for (const order of orders as any[]) {
      for (const payment of (order.payments || [])) {
        const method: string = payment.method || "other"
        paymentBreakdown[method] = (paymentBreakdown[method] || 0) + payment.amount
        totalOrderRevenue += payment.amount
      }
    }

    return {
      success: true,
      data: {
        shift: JSON.parse(JSON.stringify(shift)),
        orderCount: (orders as any[]).length,
        paymentBreakdown,
        totalOrderRevenue,
      }
    }
  } catch (error: any) {
    return { success: false, message: error.message }
  }
}

/**
 * Ambil riwayat shift dengan detail untuk semua staff di branch ini (admin use).
 */
export async function getFullShiftHistoryAction(limit: number = 20) {
  try {
    const session = await getStaffSession()
    if (!session) return { success: false, message: "Sesi tidak valid." }

    await connectToDatabase()
    const { branchId, accountId } = session

    const shifts = await Shift.find({
      accountId,
      branchId,
      status: "closed",
    })
      .sort({ closedAt: -1 })
      .limit(limit)
      .lean()

    return { success: true, data: JSON.parse(JSON.stringify(shifts)) }
  } catch (error: any) {
    return { success: false, message: error.message }
  }
}
