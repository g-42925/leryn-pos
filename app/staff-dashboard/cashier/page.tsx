export const dynamic = "force-dynamic"

import { getStaffSession } from "@/lib/auth"
import { redirect } from "next/navigation"
import { getOrdersAction } from "@/app/actions/staff-orders"
import { getActiveShiftAction } from "@/app/actions/manage-shift"
import { CashierClient } from "./CashierClient"

export default async function CashierPage() {
  const session = await getStaffSession()
  if (!session?.staffId || !session.branchId) redirect("/staff-login")

  const { branchId, accountId } = session as { branchId: string; accountId: string }

  // Cek apakah kasir sudah punya shift yang terbuka
  const shiftRes = await getActiveShiftAction()
  const activeShift = shiftRes.success ? shiftRes.data : null

  // Fetch active orders (yang sudah diaktifkan oleh waitress)
  const res = await getOrdersAction(accountId, branchId, "active")
  const activeOrders = res.success ? res.data : []

  return (
    <div className="flex flex-col h-full bg-slate-50 relative">
      <CashierClient activeOrders={activeOrders} activeShift={activeShift} />
    </div>
  )
}
