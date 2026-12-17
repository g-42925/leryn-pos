export const dynamic = "force-dynamic"

import { getStaffSession } from "@/lib/auth"
import { getOrdersAction } from "@/app/actions/staff-orders"
import { OrderCard } from "../components/order-card"
import { CookingPot } from "lucide-react"
import { AutoRefresh } from "./AutoRefresh"
import { OfflineActiveList } from "./OfflineActiveList"

export default async function ActiveOrdersPage() {
  const session = await getStaffSession()
  if (!session?.branchId) return null

  const { branchId, accountId } = session as { branchId: string; accountId: string }

  const result = await getOrdersAction(accountId, branchId, "active")
  const orders = result.data || []

  if (orders.length === 0) {
    return (
      <div className="flex flex-col gap-4">
        <AutoRefresh intervalMs={10000} />
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-6">
          <OfflineActiveList />
        </div>
        <div className="h-48 flex flex-col items-center justify-center text-gray-400 gap-4 px-4 text-center">
          <div className="w-20 h-20 sm:w-24 sm:h-24 bg-gray-100 rounded-full flex items-center justify-center">
            <CookingPot size={36} className="text-gray-300 sm:hidden" />
            <CookingPot size={40} className="text-gray-300 hidden sm:block" />
          </div>
          <p className="font-medium text-base sm:text-lg">Belum ada pesanan aktif dari server</p>
        </div>
      </div>
    )
  }

  return (
    <>
      <AutoRefresh intervalMs={10000} />
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-6">
        <OfflineActiveList />
        {orders.map((order: any) => (
          <OrderCard key={order._id} order={order} />
        ))}
      </div>
    </>
  )
}
