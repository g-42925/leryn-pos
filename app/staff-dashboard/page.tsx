import { cookies } from "next/headers"
import { redirect } from "next/navigation"

export default async function StaffDashboardPage() {
  const cookieStore = await cookies()
  const module = cookieStore.get("staff_module")?.value

  if (module === "kitchen") {
    redirect("/staff-dashboard/kds")
  } else if (module === "monitor") {
    redirect("/staff-dashboard/kds-monitor")
  } else if (module === "cashier") {
    redirect("/staff-dashboard/cashier")
  }

  // default: staff (waitress/order taker)
  redirect("/staff-dashboard/orders/draft")
}
