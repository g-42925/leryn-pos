import { NextRequest, NextResponse } from "next/server"
import crypto from "crypto"
import { connectToDatabase } from "@/lib/mongodb"
import Order from "@/model/order"
import Table from "@/model/table"
import { recordNonCashToShiftByOrder } from "@/app/actions/process-payment"

/**
 * Verifikasi signature Midtrans:
 * SHA512(order_id + status_code + gross_amount + server_key)
 */
function verifySignature(
  orderId: string,
  statusCode: string,
  grossAmount: string,
  serverKey: string,
  incomingSignature: string
): boolean {
  const input = orderId + statusCode + grossAmount + serverKey
  const computed = crypto.createHash("sha512").update(input).digest("hex")
  return computed === incomingSignature
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()

    const {
      order_id,
      status_code,
      gross_amount,
      signature_key,
      transaction_status,
      fraud_status,
    } = body

    console.log("[Midtrans Webhook] Received:", { order_id, transaction_status, fraud_status })

    // --- 1. Verifikasi signature ---
    const serverKey = process.env.MIDTRANS_SERVER_KEY || ""
    const isValid = verifySignature(order_id, status_code, gross_amount, serverKey, signature_key)
    if (!isValid) {
      console.warn("[Midtrans Webhook] Invalid signature for order:", order_id)
      return NextResponse.json({ message: "Invalid signature" }, { status: 403 })
    }

    // --- 2. Hanya proses pembayaran yang berhasil ---
    const isSettled =
      transaction_status === "settlement" ||
      (transaction_status === "capture" && fraud_status === "accept")

    if (!isSettled) {
      console.log("[Midtrans Webhook] Non-settlement status, skip:", transaction_status)
      return NextResponse.json({ message: "OK - not settled" }, { status: 200 })
    }

    // --- 3. Parse order_id untuk deteksi mode ---
    // Format: "{mongoId}-ALL"  atau  "{mongoId}-SEAT-{no,no,...}"
    await connectToDatabase()

    const allPattern = /^(.+)-ALL$/
    const seatPattern = /^(.+)-SEAT-(.+)$/

    if (allPattern.test(order_id)) {
      // Mode ALL: lunaskan semua seat, ubah status completed
      const mongoId = order_id.match(allPattern)![1]
      const order = await Order.findById(mongoId)
      if (!order) {
        return NextResponse.json({ message: "Order not found" }, { status: 404 })
      }

      // Update semua seatPayments → paid
      order.seatPayments.forEach((sp: any) => {
        sp.status = "paid"
        sp.paidAt = new Date()
      })
      order.markModified("seatPayments")
      order.paymentStatus = "paid"
      order.status = "completed"
      await order.save()

      // Bebaskan meja
      if (order.tableId) {
        await Table.findByIdAndUpdate(order.tableId, { status: "available" })
      }

      await recordNonCashToShiftByOrder(mongoId, parseFloat(gross_amount), "qris")

      console.log("[Midtrans Webhook] Order completed (ALL):", mongoId)
    } else if (seatPattern.test(order_id)) {
      // Mode SPLIT BILL: lunaskan seat tertentu
      const matches = order_id.match(seatPattern)!
      const mongoId = matches[1]
      const seatNos = matches[2].split(",").map(Number)

      const order = await Order.findById(mongoId)
      if (!order) {
        return NextResponse.json({ message: "Order not found" }, { status: 404 })
      }

      // Tandai seat yang dibayar sebagai 'paid'
      order.seatPayments.forEach((sp: any) => {
        if (seatNos.includes(sp.seatNo)) {
          sp.status = "paid"
          sp.paidAt = new Date()
        }
      })
      order.markModified("seatPayments")

      // Cek apakah semua seat sudah 'paid'
      const allPaid = order.seatPayments.every((sp: any) => sp.status === "paid")

      if (allPaid) {
        order.paymentStatus = "paid"
        order.status = "completed"
        if (order.tableId) {
          await Table.findByIdAndUpdate(order.tableId, { status: "available" })
        }
        await recordNonCashToShiftByOrder(mongoId, parseFloat(gross_amount), "qris")
        console.log("[Midtrans Webhook] Order completed (SPLIT - all seats paid):", mongoId)
      } else {
        order.paymentStatus = "partial"
        order.status = "partially_paid"
        console.log("[Midtrans Webhook] Order partially paid, seats done:", seatNos, "order:", mongoId)
      }

      await order.save()
    } else {
      console.warn("[Midtrans Webhook] Unrecognized order_id format:", order_id)
    }

    return NextResponse.json({ message: "OK" }, { status: 200 })
  } catch (error: any) {
    console.error("[Midtrans Webhook] Error:", error?.message)
    return NextResponse.json({ message: "Internal Server Error" }, { status: 500 })
  }
}
