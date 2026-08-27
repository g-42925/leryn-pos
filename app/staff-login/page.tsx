import { cookies } from "next/headers"
import { redirect } from "next/navigation"
import { StaffLoginForm } from "./form"

export default async function StaffLoginPage() {
  const cookieStore = await cookies()
  const sessionToken = cookieStore.get("session_token")

  // Must be logged in as account first
  if (!sessionToken) redirect("/login")

  // Selalu tampilkan form agar staff bisa memilih modul (KDS atau Staff Dashboard)
  // bahkan jika sudah login sebelumnya
  return <StaffLoginForm />
}
