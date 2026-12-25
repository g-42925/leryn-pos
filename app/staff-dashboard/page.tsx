import { cookies } from "next/headers"
import { redirect } from "next/navigation"
import { getStaffSession } from "@/lib/auth"

export default async function StaffDashboardPage() {
  const cookieStore = await cookies()
  let staffModule = cookieStore.get("staff_module")?.value

  if (!staffModule) {
    const session = await getStaffSession()
    staffModule = session?.module
  }

  if (staffModule === "kitchen") {
    redirect("/staff-dashboard/kds")
  } else if (staffModule === "bar") {
    redirect("/staff-dashboard/bar")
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
