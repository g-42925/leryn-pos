import Customer from "@/model/customer"
import LoyaltyTransaction from "@/model/loyalty-transaction"
import { computeEarnedPoints } from "@/lib/loyalty"

/**
 * Beri poin untuk order yang sudah dibayar. Idempoten per orderId sehingga
 * aman dipanggil dari webhook maupun pembayaran tunai.
 */
export async function awardPointsForOrder(params: {
  accountId: string
  branchId: string
  orderId: string
  totalAmount: number
  customerPhone?: string
  customerName?: string
}): Promise<{ awarded: number }> {
  const phone = (params.customerPhone || "").replace(/\s+/g, "")
  if (!phone) return { awarded: 0 }

  const points = computeEarnedPoints(params.totalAmount)
  if (points <= 0) return { awarded: 0 }

  const existing = await LoyaltyTransaction.findOne({
    accountId: params.accountId,
    orderId: params.orderId,
    type: "earn",
  })
  if (existing) return { awarded: 0 }

  let customer = await Customer.findOne({ accountId: params.accountId, phone })
  if (!customer) {
    customer = await Customer.create({
      accountId: params.accountId,
      name: params.customerName || `Pelanggan ${phone.slice(-4)}`,
      phone,
      email: "",
      address: "",
      loyaltyPoints: 0,
    })
  }

  customer.loyaltyPoints = (customer.loyaltyPoints || 0) + points
  await customer.save()

  await LoyaltyTransaction.create({
    accountId: params.accountId,
    branchId: params.branchId,
    customerId: customer._id,
    orderId: params.orderId,
    type: "earn",
    points,
    balanceAfter: customer.loyaltyPoints,
    note: `Poin dari pesanan ${params.orderId}`,
  })

  return { awarded: points }
}
