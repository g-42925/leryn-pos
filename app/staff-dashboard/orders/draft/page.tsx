import { getStaffSession } from "@/lib/auth"
import { getOrdersAction } from "@/app/actions/staff-orders"
import { getMenusAction, getBranchCategoriesAction } from "@/app/actions/manage-menu"
import { getAdditionalMenusAction } from "@/app/actions/manage-additional-menu"
import { OrderCard } from "../components/order-card"
import { ClipboardList } from "lucide-react"
import { OfflineDraftList } from "./OfflineDraftList"

export default async function DraftOrdersPage() {
  const session = await getStaffSession()
  if (!session?.branchId) return null

  const { branchId, accountId } = session as { branchId: string; accountId: string }

  const [result, menusRes, categoriesRes, additionalsRes] = await Promise.all([
    getOrdersAction(accountId, branchId, "draft"),
    getMenusAction(accountId),
    getBranchCategoriesAction(branchId, accountId),
    getAdditionalMenusAction(accountId),
  ])

  const orders = result.data || []
  const allMenus = menusRes.data || []
  const categories = categoriesRes.data || []

  // Filter menu berdasarkan branch
  const menus = allMenus.filter(
    (m: any) => m.branchId?._id === branchId || m.branchId === branchId
  )

  const toppings = (additionalsRes.data || [])
    .filter((a: any) => a.branchId?._id === branchId || a.branchId === branchId)
    .map((a: any) => ({
      menuId: a.menuId?._id ?? a.menuId,
      name: a.name,
      price: a.price,
    }))

  if (orders.length === 0) {
    return (
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-6">
          <OfflineDraftList />
        </div>
        <div className="h-48 flex flex-col items-center justify-center text-gray-400 gap-4 px-4 text-center">
          <div className="w-20 h-20 sm:w-24 sm:h-24 bg-gray-100 rounded-full flex items-center justify-center">
            <ClipboardList size={36} className="text-gray-300 sm:hidden" />
            <ClipboardList size={40} className="text-gray-300 hidden sm:block" />
          </div>
          <p className="font-medium text-base sm:text-lg">Belum ada pesanan draft dari server</p>
        </div>
      </div>
    )
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-6">
      <OfflineDraftList />
      {orders.map((order: any) => (
        <OrderCard key={order._id} order={order} menus={menus} categories={categories} toppings={toppings} />
      ))}
    </div>
  )
}
