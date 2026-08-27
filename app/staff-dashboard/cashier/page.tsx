export const dynamic = "force-dynamic"

import { ArrowLeft, CreditCard, Search, ShoppingBag } from "lucide-react"
import Link from "next/link"
import { cookies } from "next/headers"
import { redirect } from "next/navigation"
import { getOrdersAction } from "@/app/actions/staff-orders"
import { CashierClient } from "./CashierClient"

export default async function CashierPage() {
  const cookieStore = await cookies()
  const staffToken = cookieStore.get("staff_session_token")?.value

  if (!staffToken) redirect("/staff-login")

  const [staffId, branchId, accountId] = staffToken.split("|")
  if (!staffId || !branchId || !accountId) {
    redirect("/staff-login")
  }

  // Fetch active orders (yang sudah diaktifkan oleh waitress)
  const res = await getOrdersAction(accountId, branchId, "active")
  const activeOrders = res.success ? res.data : []

  return (
    <div className="flex flex-col h-screen bg-slate-50">
      <CashierClient activeOrders={activeOrders} />
    </div>
  )
}
