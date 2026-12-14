"use server"

import MidtransClient from "midtrans-client"

const isProduction = process.env.MIDTRANS_IS_PRODUCTION === "true"

const snap = new MidtransClient.Snap({
  isProduction,
  serverKey: process.env.MIDTRANS_SERVER_KEY || "",
  clientKey: process.env.MIDTRANS_CLIENT_KEY || "",
})

const core = new MidtransClient.CoreApi({
  isProduction,
  serverKey: process.env.MIDTRANS_SERVER_KEY || "",
  clientKey: process.env.MIDTRANS_CLIENT_KEY || "",
})

export interface MidtransItemDetail {
  id: string
  price: number
  quantity: number
  name: string
}

export interface CreateSnapTokenPayload {
  orderId: string
  grossAmount: number
  itemDetails: MidtransItemDetail[]
  customerName?: string
  customerEmail?: string
}

export async function createSnapToken(payload: CreateSnapTokenPayload) {
  try {
    const { orderId, grossAmount, itemDetails, customerName, customerEmail } = payload

    const parameter = {
      transaction_details: {
        order_id: orderId,
        gross_amount: Math.round(grossAmount),
      },
      item_details: itemDetails.map((item) => ({
        id: item.id,
        price: Math.round(item.price),
        quantity: item.quantity,
        name: item.name.substring(0, 50),
      })),
      customer_details: {
        first_name: customerName || "Guest",
        email: customerEmail || "guest@lerynpos.id",
      },
    }

    const transaction = await snap.createTransaction(parameter)

    return {
      success: true,
      token: transaction.token as string,
      redirectUrl: transaction.redirect_url as string,
    }
  } catch (error: any) {
    console.error("[Midtrans] createSnapToken error:", error?.message)
    return {
      success: false,
      token: null as null,
      redirectUrl: null as null,
      message: error?.message || "Gagal membuat transaksi Midtrans",
    }
  }
}

/**
 * Refund transaksi Midtrans (QRIS, kartu, e-wallet, VA) lewat Core API.
 * Dipakai saat void/refund pesanan supaya uang non-tunai benar-benar
 * dikembalikan ke metode asalnya, bukan dicatat sebagai uang tunai.
 */
export async function refundMidtransTransaction(params: {
  midtransOrderId: string
  amount: number
  reason: string
}): Promise<{ success: boolean; message?: string; refundKey?: string }> {
  const { midtransOrderId, amount, reason } = params
  if (!midtransOrderId) {
    return { success: false, message: "Transaksi Midtrans untuk pesanan ini tidak ditemukan." }
  }
  if (!Number.isFinite(amount) || amount <= 0) {
    return { success: false, message: "Jumlah refund tidak valid." }
  }
  if (!process.env.MIDTRANS_SERVER_KEY) {
    return { success: false, message: "MIDTRANS_SERVER_KEY belum diset; refund non-tunai tidak dapat diproses." }
  }

  try {
    const response: any = await (core as any).transaction.refund(midtransOrderId, {
      refund_key: `${midtransOrderId}-${Date.now()}`,
      amount: Math.round(amount),
      reason: reason.substring(0, 200),
    })
    return {
      success: true,
      refundKey: response?.refund_key || response?.refund_id || "",
    }
  } catch (error: any) {
    const detail =
      error?.ApiResponse?.status_message ||
      error?.message ||
      "Gagal memproses refund ke Midtrans"
    console.error("[Midtrans] refund error:", detail)
    return { success: false, message: detail }
  }
}
