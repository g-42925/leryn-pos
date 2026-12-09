import { cookies } from "next/headers"
import { redirect } from "next/navigation"

export default async function StaffDashboardPage() {
  const cookieStore = await cookies()
  const staffModule = cookieStore.get("staff_module")?.value

  if (staffModule === "kitchen") {
    redirect("/staff-dashboard/kds")
  } else if (staffModule === "waitress") {
    redirect("/staff-dashboard/orders/draft")
  } else if (staffModule === "monitor") {
    redirect("/staff-dashboard/kds-monitor")
  } else if (staffModule === "cashier") {
    redirect("/staff-dashboard/cashier")
  }

  // default: orders
  redirect("/staff-dashboard/orders/draft")
}
