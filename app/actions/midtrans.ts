"use server"

import MidtransClient from "midtrans-client"

const snap = new MidtransClient.Snap({
  isProduction: false,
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
