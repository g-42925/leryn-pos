import { cookies } from "next/headers"
import { redirect } from "next/navigation"

/**
 * Layout untuk Dapur (KDS) — full screen tanpa sidebar staff.
 * Hanya diakses jika staff memilih "Dapur (KDS)" saat login.
 */
export default async function KdsLayout({ children }: { children: React.ReactNode }) {
  const cookieStore = await cookies()
  const staffToken = cookieStore.get("staff_session_token")?.value

  if (!staffToken) redirect("/staff-login")

  return (
    <div className="min-h-screen bg-slate-100">
      {children}
    </div>
  )
}
