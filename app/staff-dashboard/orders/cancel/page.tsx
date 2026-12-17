import { getStaffSession } from "@/lib/auth"
import { getOrdersAction } from "@/app/actions/staff-orders"
import { VoidedOrderCard } from "../components/voided-order-card"
import { Ban } from "lucide-react"

export default async function CancelledOrdersPage() {
  const session = await getStaffSession()
  if (!session?.branchId) return null

  const { branchId, accountId } = session as { branchId: string; accountId: string }

  const result = await getOrdersAction(accountId, branchId, "voided")
  const orders = result.data || []

  if (orders.length === 0) {
    return (
      <div className="h-full flex flex-col items-center justify-center text-gray-400 gap-4">
        <div className="w-24 h-24 bg-gray-100 rounded-full flex items-center justify-center">
          <Ban size={40} className="text-gray-300" />
        </div>
        <p className="font-medium text-lg">Belum ada pesanan dibatalkan</p>
      </div>
    )
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-6">
      {orders.map((order: any) => (
        <VoidedOrderCard key={order._id} order={order} />
      ))}
    </div>
  )
}
