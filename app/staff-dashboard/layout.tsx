import { redirect } from "next/navigation"
import { StaffNavigation } from "./navigation"
import Staff from "@/model/staff"
import Branch from "@/model/branch"
import { connectToDatabase } from "@/lib/mongodb"
import { getStaffSession } from "@/lib/auth"

import { StaffLayoutContent } from "./LayoutContent"

export default async function StaffDashboardLayout({ children }: { children: React.ReactNode }) {
  const session = await getStaffSession()

  if (!session || !session.branchId) redirect("/staff-login")

  await connectToDatabase()
  const staff = await Staff.findOne(
    { _id: session.sub, accountId: session.accountId, branchId: session.branchId },
    { name: 1, role: 1 }
  ).lean()
  const branch = await Branch.findOne(
    { _id: session.branchId, accountId: session.accountId },
    { name: 1 }
  ).lean()

  if (!staff || !branch) {
    redirect("/staff-login")
  }

  return (
    <StaffLayoutContent
      navigation={<StaffNavigation name={staff.name} branchName={branch.name} role={staff.role} module={session.module || "staff"} />}
    >
      {children}
    </StaffLayoutContent>
  )
}
