import { NextRequest, NextResponse } from "next/server"
import { connectToDatabase } from "@/lib/mongodb"
import Order from "@/model/order"
import MidtransClient from "midtrans-client"
import { getStaffSession } from "@/lib/auth"

const snap = new MidtransClient.Snap({
  isProduction: process.env.MIDTRANS_IS_PRODUCTION === "true",
  serverKey: process.env.MIDTRANS_SERVER_KEY || "",
  clientKey: process.env.MIDTRANS_CLIENT_KEY || "",
})

export async function POST(req: NextRequest) {
  try {
    // Hanya kasir/staff yang login dan berhak atas order ini yang boleh membuat token.
    const session = await getStaffSession()
    if (!session) {
      return NextResponse.json({ success: false, message: "Tidak terautentikasi" }, { status: 401 })
    }

    const body = await req.json()
    const { orderId, mode, seatNos } = body

    if (!orderId || !mode) {
      return NextResponse.json({ success: false, message: "orderId and mode are required" }, { status: 400 })
    }

    await connectToDatabase()
    const order = await Order.findById(orderId).lean() as any
    if (!order) {
      return NextResponse.json({ success: false, message: "Order tidak ditemukan" }, { status: 404 })
    }

    if (order.accountId !== session.accountId) {
      return NextResponse.json({ success: false, message: "Order tidak ditemukan" }, { status: 404 })
    }
    if (session.branchId && order.branchId !== session.branchId) {
      return NextResponse.json({ success: false, message: "Order bukan milik cabang Anda" }, { status: 403 })
    }

    if (!order.seatPayments || order.seatPayments.length === 0) {
      return NextResponse.json({ success: false, message: "SeatPayments belum diinisialisasi" }, { status: 400 })
    }

    let midtransOrderId: string
    let grossAmount: number
    let itemDetails: any[]

    if (mode === "all") {
      const unpaidSeats = order.seatPayments.filter((sp: any) => sp.status === "unpaid")
      if (unpaidSeats.length === 0) {
        return NextResponse.json({ success: false, message: "Semua seat sudah terbayar" }, { status: 400 })
      }

      midtransOrderId = `${orderId}-ALL`
      grossAmount = unpaidSeats.reduce((acc: number, sp: any) => acc + sp.subtotal, 0)

      const unpaidSeatNos = new Set(unpaidSeats.map((sp: any) => sp.seatNo))
      itemDetails = order.items
        .filter((item: any) => unpaidSeatNos.has(item.seat || 1))
        .map((item: any) => {
          const additionalsTotal = (item.additionals || []).reduce((a: number, x: any) => a + x.price, 0)
          return {
            id: item.menuId,
            price: Math.round(item.price + additionalsTotal),
            quantity: item.quantity,
            name: (item.menuName || "Item").substring(0, 50),
          }
        })
    } else if (mode === "split") {
      const requestedSeats: number[] = Array.isArray(seatNos) ? seatNos.map(Number).filter(Number.isFinite) : []
      if (requestedSeats.length === 0) {
        return NextResponse.json({ success: false, message: "seatNos diperlukan untuk mode split" }, { status: 400 })
      }

      const selectedSeats = order.seatPayments.filter(
        (sp: any) => requestedSeats.includes(sp.seatNo) && sp.status === "unpaid"
      )
      if (selectedSeats.length === 0) {
        return NextResponse.json({ success: false, message: "Seat yang dipilih sudah terbayar atau tidak valid" }, { status: 400 })
      }

      midtransOrderId = `${orderId}-SEAT-${requestedSeats.sort((a, b) => a - b).join(",")}`
      grossAmount = selectedSeats.reduce((acc: number, sp: any) => acc + sp.subtotal, 0)

      itemDetails = []
      for (const seatNo of requestedSeats) {
        const seatItems = order.items.filter((item: any) => (item.seat || 1) === seatNo)
        for (const item of seatItems) {
          const additionalsTotal = (item.additionals || []).reduce((a: number, x: any) => a + x.price, 0)
          itemDetails.push({
            id: `${item.menuId}-S${seatNo}`,
            price: Math.round(item.price + additionalsTotal),
            quantity: item.quantity,
            name: `[Seat ${seatNo}] ${item.menuName}`.substring(0, 50),
          })
        }
      }
    }
    else {
      return NextResponse.json({ success: false, message: "Mode tidak valid" }, { status: 400 })
    }

    // Adjustment for rounding differences
    const itemsTotal = itemDetails.reduce((a: number, i: any) => a + i.price * i.quantity, 0)
    const diff = Math.round(grossAmount) - itemsTotal
    if (diff !== 0) {
      itemDetails.push({ id: "ADJ", price: diff, quantity: 1, name: "Penyesuaian" })
    }
    itemDetails = itemDetails.filter((i: any) => i.price !== 0)

    const parameter = {
      transaction_details: {
        order_id: midtransOrderId,
        gross_amount: Math.round(grossAmount),
      },
      item_details: itemDetails,
      customer_details: { first_name: "Guest", email: "guest@lerynpos.id" },
    }

    const transaction = await snap.createTransaction(parameter)

    // Tandai seat yang menunggu pembayaran QRIS
    order.seatPayments.forEach((sp: any) => {
      if (sp.status === "unpaid") {
        sp.midtransOrderId = midtransOrderId
        sp.midtransStatus = "pending"
        sp.failedReason = ""
      }
    })
    order.markModified("seatPayments")
    await order.save()

    return NextResponse.json({
      success: true,
      token: transaction.token,
      midtransOrderId,
    })
  }
  catch (error: any) {
    console.error("[create-token] Error:", error?.message)
    return NextResponse.json(
      { success: false, message: error?.message || "Gagal membuat token Midtrans" },
      { status: 500 }
    )
  }
}
