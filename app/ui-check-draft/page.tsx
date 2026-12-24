"use client"

import { useState } from "react"
import { EditDraftModal } from "@/app/staff-dashboard/orders/components/edit-draft-modal"

const categories = [{ _id: "c1", name: "Minuman" }]

const menus = [
  { _id: "m1", name: "Kopi Susu", price: 18000, categoryId: "c1", taxIncluded: false },
  { _id: "m2", name: "Teh Manis", price: 8000, categoryId: "c1", taxIncluded: false },
  { _id: "m3", name: "Roti Bakar", price: 12000, categoryId: "c1", taxIncluded: false },
]

const toppings = [
  { menuId: "", name: "Susu", price: 5000, availableQty: 10, usageUnit: "ml", stockUnit: "ml", conversionValue: 1 },
  { menuId: "", name: "Gula", price: 2000, availableQty: 500, usageUnit: "g", stockUnit: "kg", conversionValue: 1000 },
]

const order = {
  _id: "o1",
  orderType: "dine-in",
  tableName: "A1",
  orderNumber: "12",
  pax: 1,
  items: [
    {
      menuId: "m1",
      menuName: "Kopi Susu",
      quantity: 1,
      price: 18000,
      taxIncluded: false,
      seat: 1,
      additionals: [{ name: "Susu", price: 25000, unitPrice: 5000, quantity: 5, usageUnit: "ml", stockUnit: "ml", conversionValue: 1 }],
    },
    { menuId: "m2", menuName: "Teh Manis", quantity: 1, price: 8000, taxIncluded: false, seat: 1, additionals: [] },
  ],
}

export default function UiCheckDraftPage() {
  const [open, setOpen] = useState(true)
  return (
    <div className="p-4">
      {open ? (
        <EditDraftModal order={order} menus={menus} categories={categories} toppings={toppings} onClose={() => setOpen(false)} />
      ) : (
        <p>Modal ditutup</p>
      )}
    </div>
  )
}
