import { redirect } from "next/navigation"
import { Form } from "./form"
import { getAccountSession, getAdminSession } from "@/lib/auth"

export default async function AdminLogin() {
  const account = await getAccountSession()
  const admin = await getAdminSession()

  if (!account) redirect("/login")
  if (admin && admin.accountId === account.accountId) redirect("/admin-dashboard")

  return <Form />
}
