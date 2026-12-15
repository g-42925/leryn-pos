import { getActiveShiftsForBranchAction } from "@/app/actions/manage-shift"
import { getStaffSession } from "@/lib/auth"
import { getTableAreasAction, getBranchTablesAction } from "@/app/actions/manage-table"
import { getMenusAction, getBranchCategoriesAction } from "@/app/actions/manage-menu"
import { getTaxesAction } from "@/app/actions/manage-tax"
import { getPromotionsAction } from "@/app/actions/manage-promotion"
import { getAdditionalMenusAction } from "@/app/actions/manage-additional-menu"
import { TableMap } from "./table-map"
import { LayoutDashboard } from "lucide-react"

export default async function StaffTablesPage() {
  const session = await getStaffSession()
  if (!session?.branchId || !session.staffId) return null

  const { staffId, branchId, accountId } = session as { staffId: string; branchId: string; accountId: string }

  // Fetch all areas and tables for this branch/account
  const areasRes = await getTableAreasAction(accountId, branchId)
  const tablesRes = await getBranchTablesAction(accountId, branchId)
  
  const menusRes = await getMenusAction(accountId)
  const categoriesRes = await getBranchCategoriesAction(branchId, accountId)
  
  // Fetch active taxes and promotions
  const taxesRes = await getTaxesAction(accountId)
  const promosRes = await getPromotionsAction(accountId, branchId)

  // Fetch active shifts for the branch
  const activeShiftsRes = await getActiveShiftsForBranchAction(accountId, branchId)

  const additionalsRes = await getAdditionalMenusAction(accountId)

  const areas = areasRes.data || []
  const tables = tablesRes.data || []
  const allMenus = menusRes.data || []
  const categories = categoriesRes.data || []
  const taxes = taxesRes.data || []
  const promotions = (promosRes.data || []).filter((p: any) => p.isActive)
  const activeShifts = activeShiftsRes.data || []
  const toppings = (additionalsRes.data || [])
    .filter((a: any) => a.branchId?._id === branchId || a.branchId === branchId)
    .map((a: any) => ({
      menuId: a.menuId?._id ?? a.menuId,
      name: a.name,
      price: a.price,
    }))
  
  // Filter menus by branchId
  const menus = allMenus.filter((m: any) => m.branchId?._id === branchId || m.branchId === branchId)

  if (areas.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-full text-gray-400 gap-4">
        <div className="w-24 h-24 bg-gray-100 rounded-full flex items-center justify-center">
          <LayoutDashboard size={40} className="text-gray-300" />
        </div>
        <p className="font-medium text-lg">Belum ada peta meja (Area) untuk cabang ini</p>
      </div>
    )
  }

  return (
    <div className="flex flex-col h-full bg-white relative">
      <div className="flex-1 p-6 relative overflow-hidden bg-gray-50/50">
        <TableMap 
          areas={areas} 
          tables={tables} 
          menus={menus}
          categories={categories}
          taxes={taxes}
          promotions={promotions}
          activeShifts={activeShifts}
          toppings={toppings}
          staffId={staffId}
          branchId={branchId}
          accountId={accountId}
        />
      </div>
    </div>
  )
}
