import { NextRequest, NextResponse } from "next/server"
import { connectToDatabase } from "@/lib/mongodb"
import Order from "@/model/order"
import Table from "@/model/table"

export async function PUT(req: NextRequest) {
  try {
    const body = await req.json()
    const { orderId, method = "qris", amount, seatNos } = body

    if (!orderId) {
      return NextResponse.json({ success: false, message: "orderId is required" }, { status: 400 })
    }

    await connectToDatabase()

    const order = await Order.findById(orderId)
    if (!order) {
      return NextResponse.json({ success: false, message: "Order not found" }, { status: 404 })
    }

    const now = new Date()

    // Jika seatNos dikirim (split bill), update hanya seat tersebut, jika tidak, update semua unpaid
    const targetSeats = seatNos || order.seatPayments.filter((sp: any) => sp.status === "unpaid").map((sp: any) => sp.seatNo)

    order.seatPayments.forEach((sp: any) => {
      if (targetSeats.includes(sp.seatNo)) {
        sp.status = "paid"
        sp.paidAt = now
      }
    })
    order.markModified("seatPayments")

    // Record payment transaction snapshot
    const totalPaid = amount ?? order.seatPayments
      .filter((sp: any) => targetSeats.includes(sp.seatNo))
      .reduce((acc: number, sp: any) => acc + sp.subtotal, 0)
      
    // Always add payment transaction since they are unique per split
    order.payments.push({
      method,
      amount: totalPaid,
      seatNos: targetSeats,
    })

    // Complete the order conditionally
    const allPaid = order.seatPayments.every((sp: any) => sp.status === "paid")

    if (allPaid) {
      order.paymentStatus = "paid"
      order.status = "completed"

      // Free the table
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
    return NextResponse.json({ success: false, message: "Internal server error: " + error.message }, { status: 500 })
  }
}