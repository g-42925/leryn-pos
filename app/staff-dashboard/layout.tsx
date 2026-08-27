import { cookies } from "next/headers"
import { redirect } from "next/navigation"
import { StaffNavigation } from "./navigation"
import Staff from "@/model/staff"
import Branch from "@/model/branch"
import { connectToDatabase } from "@/lib/mongodb"

import { StaffLayoutContent } from "./LayoutContent"

export default async function StaffDashboardLayout({ children }: { children: React.ReactNode }) {
  const cookieStore = await cookies()
  const staffToken = cookieStore.get("staff_session_token")?.value

  if (!staffToken) redirect("/staff-login")

  const [staffId, branchId, accountId] = staffToken.split("|")
  if (!staffId || !branchId || !accountId) {
    redirect("/staff-login")
  }

  await connectToDatabase()
  const staff = await Staff.findById(staffId).select("name role").lean()
  const branch = await Branch.findById(branchId).select("name").lean()

  if (!staff || !branch) {
    redirect("/staff-login")
  }

  return (
    <StaffLayoutContent
      navigation={<StaffNavigation name={staff.name} branchName={branch.name} role={staff.role} />}
    >
      {children}
    </StaffLayoutContent>
  )
}
