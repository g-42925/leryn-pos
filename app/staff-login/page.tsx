import { redirect } from "next/navigation"
import { getAccountSession } from "@/lib/auth"
import { StaffLoginForm } from "./form"

export default async function StaffLoginPage() {
  const session = await getAccountSession()

  // Must be logged in as account first
  if (!session) redirect("/login")

  // Selalu tampilkan form agar staff bisa memilih modul (KDS atau Staff Dashboard)
  // bahkan jika sudah login sebelumnya
  return <StaffLoginForm accountId={session.accountId} />
}
