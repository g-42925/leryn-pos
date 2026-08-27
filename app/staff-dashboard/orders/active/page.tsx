export const dynamic = "force-dynamic"

import { cookies } from "next/headers"
import { getOrdersAction } from "@/app/actions/staff-orders"
import { OrderCard } from "../components/order-card"
import { CookingPot } from "lucide-react"
import { AutoRefresh } from "./AutoRefresh"

export default async function ActiveOrdersPage() {
  const cookieStore = await cookies()
  const token = cookieStore.get("staff_session_token")?.value
  if (!token) return null

  const [, branchId, accountId] = token.split("|")
  if (!branchId || !accountId) return null

  const result = await getOrdersAction(accountId, branchId, "active")
  const orders = result.data || []

  if (orders.length === 0) {
    return (
      <div className="h-full flex flex-col items-center justify-center text-gray-400 gap-4">
        <AutoRefresh intervalMs={10000} />
        <div className="w-24 h-24 bg-gray-100 rounded-full flex items-center justify-center">
          <CookingPot size={40} className="text-gray-300" />
        </div>
        <p className="font-medium text-lg">Belum ada pesanan aktif</p>
      </div>
    )
  }

  return (
    <>
      <AutoRefresh intervalMs={10000} />
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
        {orders.map((order: any) => (
          <OrderCard key={order._id} order={order} />
        ))}
      </div>
    </>
  )
}
