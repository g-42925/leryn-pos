"use client"

import { OrderDetailsModal } from "@/app/staff-dashboard/orders/components/order-details-modal"

const order = {
  _id: "dev-tax-check",
  orderNumber: "005",
  subtotal: 30000,
  totalDiscountAmount: 0,
  serviceCharges: [{ name: "biaya layanan", percentage: 100, amount: 30000 }],
  taxes: [
    { name: "PPN", percentage: 11, amount: 6273, included: 2973 },
    { name: "pbjt", percentage: 10, amount: 5457, included: 2457 },
  ],
  totalAmount: 66300,
  items: [{ menuName: "Nasi Goreng Ayam", price: 30000, quantity: 1, taxIncluded: true, additionals: [] }],
  payments: [],
}

export default function Page() {
  return <OrderDetailsModal order={order} onClose={() => {}} />
}
