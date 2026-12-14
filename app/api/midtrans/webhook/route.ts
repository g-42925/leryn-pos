import { NextRequest, NextResponse } from "next/server"
import crypto from "crypto"
import { connectToDatabase } from "@/lib/mongodb"
import Order from "@/model/order"
import Table from "@/model/table"
import { awardPointsForOrder } from "@/lib/loyalty-service"
import { logAudit } from "@/lib/audit"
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
  if (!incomingSignature || incomingSignature.length !== computed.length) return false
  return crypto.timingSafeEqual(Buffer.from(computed), Buffer.from(incomingSignature))
}

const settle = (
  order: any,
  predicate: (sp: any) => boolean
) => {
  const now = new Date()
  order.seatPayments.forEach((sp: any) => {
    if (predicate(sp)) {
      sp.status = "paid"
      sp.midtransStatus = "settled"
      sp.paidAt = now
    }
  })
  order.markModified("seatPayments")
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

    if (typeof order_id !== "string" || typeof signature_key !== "string") {
      return NextResponse.json({ message: "Bad request" }, { status: 400 })
    }

    // --- 1. Verifikasi signature ---
    const serverKey = process.env.MIDTRANS_SERVER_KEY || ""
    if (!serverKey) {
      console.error("[Midtrans Webhook] MIDTRANS_SERVER_KEY belum diset")
      return NextResponse.json({ message: "Webhook not configured" }, { status: 500 })
    }

    const isValid = verifySignature(order_id, String(status_code), String(gross_amount), serverKey, signature_key)
    if (!isValid) {
      console.warn("[Midtrans Webhook] Invalid signature for order:", order_id)
      return NextResponse.json({ message: "Invalid signature" }, { status: 403 })
    }

    // --- 2. Verifikasi status ---
    const isSettled =
      transaction_status === "settlement" ||
      (transaction_status === "capture" && fraud_status === "accept")

    const isFailed =
      transaction_status === "expire" ||
      transaction_status === "deny" ||
      transaction_status === "cancel"

    if (isFailed) {
      await connectToDatabase()

      const allPatternFail = /^(.+)-ALL$/
      const seatPatternFail = /^(.+)-SEAT-(.+)$/
      const matchAll = order_id.match(allPatternFail)
      const matchSeat = order_id.match(seatPatternFail)
      const failedMongoId = matchAll ? matchAll[1] : matchSeat ? matchSeat[1] : null

      if (failedMongoId) {
        const failedOrder = await Order.findById(failedMongoId)
        if (failedOrder) {
          const reason = transaction_status === "expire"
            ? "Pembayaran QRIS kedaluwarsa"
            : transaction_status === "deny"
              ? "Pembayaran QRIS ditolak (fraud)"
              : "Pembayaran QRIS dibatalkan"

          failedOrder.seatPayments.forEach((sp: any) => {
            // Hanya tandai seat yang belum lunas sebagai gagal
            if (sp.status === "unpaid") {
              sp.midtransStatus = "failed"
              sp.failedReason = reason
            }
          })
          failedOrder.markModified("seatPayments")
          await failedOrder.save()
          console.log("[Midtrans Webhook] Payment failed:", { order_id, transaction_status })
        }
      }

      return NextResponse.json({ message: "OK - payment failed" }, { status: 200 })
    }

    if (!isSettled) {
      return NextResponse.json({ message: "OK - not settled" }, { status: 200 })
    }

    // --- 3. Parse order_id untuk deteksi mode ---
    // Format: "{mongoId}-ALL"  atau  "{mongoId}-SEAT-{no,no,...}"
    await connectToDatabase()

    const allPattern = /^(.+)-ALL$/
    const seatPattern = /^(.+)-SEAT-(.+)$/
    const paidAmount = parseFloat(gross_amount)

    if (!Number.isFinite(paidAmount)) {
      return NextResponse.json({ message: "Bad gross_amount" }, { status: 400 })
    }

    let mongoId: string | null = null
    let targetSeats: number[] | null = null

    if (allPattern.test(order_id)) {
      mongoId = order_id.match(allPattern)![1]
    } else if (seatPattern.test(order_id)) {
      const matches = order_id.match(seatPattern)!
      mongoId = matches[1]
      targetSeats = matches[2].split(",").map(Number).filter(Number.isFinite)
    } else {
      console.warn("[Midtrans Webhook] Unrecognized order_id format:", order_id)
      return NextResponse.json({ message: "Unrecognized order id" }, { status: 400 })
    }

    const order = await Order.findById(mongoId)
    if (!order) {
      return NextResponse.json({ message: "Order not found" }, { status: 404 })
    }

    // Amount yang dibayar harus sama dengan subtotal seat yang dilunaskan.
    const expected = (order.seatPayments || [])
      .filter((sp: any) => (targetSeats === null ? sp.status !== "paid" : targetSeats!.includes(sp.seatNo)))
      .reduce((acc: number, sp: any) => acc + (sp.subtotal || 0), 0)

    if (Math.abs(Math.round(expected) - Math.round(paidAmount)) > 1) {
      console.warn("[Midtrans Webhook] Amount mismatch", { order_id, expected, paidAmount })
      return NextResponse.json({ message: "Amount mismatch" }, { status: 400 })
    }

    if (targetSeats === null) {
      settle(order, () => true)
      order.paymentStatus = "paid"
      order.status = "completed"
    } else {
      settle(order, (sp) => targetSeats!.includes(sp.seatNo))
      const allPaid = order.seatPayments.every((sp: any) => sp.status === "paid")
      if (allPaid) {
        order.paymentStatus = "paid"
        order.status = "completed"
      } else {
        order.paymentStatus = "partial"
        order.status = "partially_paid"
      }
    }

    await order.save()

    if (order.status === "completed" && order.tableId) {
      await Table.findByIdAndUpdate(order.tableId, { status: "available" })
    }

    // Catat ke shift kasir (idempoten berdasarkan referenceId = order_id Midtrans).
    await recordNonCashToShiftByOrder(mongoId, paidAmount, "qris", `midtrans:${order_id}`)

    if (order.status === "completed" && order.customerPhone) {
      await awardPointsForOrder({
        accountId: order.accountId,
        branchId: String(order.branchId),
        orderId: String(order._id),
        totalAmount: order.totalAmount || 0,
        customerPhone: order.customerPhone,
        customerName: order.customerName,
      }).catch((err) => console.error("[Loyalty] award failed:", err?.message))
    }

    await logAudit({
      accountId: order.accountId,
      branchId: String(order.branchId),
      actorType: "system",
      actorName: "Midtrans webhook",
      action: "payment.qris_settled",
      entity: "order",
      entityId: String(order._id),
      details: { order_id, paidAmount },
    })

    console.log("[Midtrans Webhook] Payment recorded:", { order_id, targetSeats, paidAmount })
    return NextResponse.json({ message: "OK" }, { status: 200 })
  } catch (error: any) {
    console.error("[Midtrans Webhook] Error:", error?.message)
    return NextResponse.json({ message: "Internal Server Error" }, { status: 500 })
  }
}
