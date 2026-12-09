import { NextRequest, NextResponse } from "next/server"
import { connectToDatabase } from "@/lib/mongodb"
import Order from "@/model/order"
import Table from "@/model/table"
import { getStaffSession } from "@/lib/auth"

/**
 * Menandai seat yang sudah dibayar sebagai lunas.
 * Dipakai setelah pembayaran non-tunai selesai (Snap success / QRIS manual).
 * Wajib sesi staff dan hanya untuk order milik akun/cabang yang sama.
 */
export async function PUT(req: NextRequest) {
  try {
    const session = await getStaffSession()
    if (!session) {
      return NextResponse.json({ success: false, message: "Tidak terautentikasi" }, { status: 401 })
    }

    const body = await req.json()
    const { orderId, method = "qris", amount, seatNos } = body

    if (!orderId) {
      return NextResponse.json({ success: false, message: "orderId is required" }, { status: 400 })
    }
    if (!["qris", "debit", "credit", "transfer", "ewallet"].includes(method)) {
      return NextResponse.json({ success: false, message: "Metode pembayaran tidak valid" }, { status: 400 })
    }

    await connectToDatabase()

    const order = await Order.findById(orderId)
    if (!order) {
      return NextResponse.json({ success: false, message: "Order not found" }, { status: 404 })
    }
    if (order.accountId !== session.accountId || (session.branchId && order.branchId !== session.branchId)) {
      return NextResponse.json({ success: false, message: "Order not found" }, { status: 404 })
    }

    const now = new Date()

    const unpaidSeatNos = order.seatPayments
      .filter((sp: any) => sp.status === "unpaid")
      .map((sp: any) => sp.seatNo)

    // Jika seatNos dikirim (split bill), update hanya seat tersebut, jika tidak, update semua unpaid
    const targetSeats: number[] = seatNos
      ? seatNos.map(Number).filter((n: number) => Number.isFinite(n))
      : unpaidSeatNos

    const validSeats = targetSeats.filter((n) => unpaidSeatNos.includes(n))
    if (validSeats.length === 0) {
      return NextResponse.json({ success: false, message: "Seat yang dipilih sudah terbayar atau tidak valid" }, { status: 400 })
    }
    if (seatNos && validSeats.length !== targetSeats.length) {
      return NextResponse.json({ success: false, message: "Sebagian seat sudah terbayar" }, { status: 400 })
    }

    order.seatPayments.forEach((sp: any) => {
      if (validSeats.includes(sp.seatNo)) {
        sp.status = "paid"
        sp.paidAt = now
      }
    })
    order.markModified("seatPayments")

    // Jumlah yang dicatat selalu dihitung dari subtotal seat, bukan dari angka kiriman client
    const expectedAmount = order.seatPayments
      .filter((sp: any) => validSeats.includes(sp.seatNo))
      .reduce((acc: number, sp: any) => acc + sp.subtotal, 0)

    if (amount !== undefined && Math.round(Number(amount)) !== Math.round(expectedAmount)) {
      return NextResponse.json(
        { success: false, message: "Jumlah pembayaran tidak sesuai dengan tagihan seat" },
        { status: 400 }
      )
    }

    order.payments.push({
      method,
      amount: expectedAmount,
      seatNos: validSeats,
      referenceId: body.referenceId ? String(body.referenceId) : undefined,
    })

    const allPaid = order.seatPayments.every((sp: any) => sp.status === "paid")

    if (allPaid) {
      order.paymentStatus = "paid"
      order.status = "completed"

      if (order.tableId) {
        await Table.findByIdAndUpdate(order.tableId, { status: "available" })
      }
    } else {
      order.paymentStatus = "partial"
      order.status = "partially_paid"
    }

    await order.save()

    return NextResponse.json({ success: true, message: "Order updated successfully" })
  } catch (error: any) {
    console.error("[update-all] Error:", error.message)
    return NextResponse.json({ success: false, message: "Internal server error" }, { status: 500 })
  }
}
