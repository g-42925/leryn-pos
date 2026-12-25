import { cookies } from "next/headers"
import { redirect } from "next/navigation"

/**
 * Layout untuk Bar Display — full screen tanpa sidebar staff.
 * Hanya diakses jika staff memilih / memiliki akses modul Bar.
 */
export default async function BarLayout({ children }: { children: React.ReactNode }) {
  const cookieStore = await cookies()
  const staffToken = cookieStore.get("staff_session_token")?.value
  const staffModule = cookieStore.get("staff_module")?.value

  if (!staffToken) redirect("/staff-login")
  if (staffModule && staffModule !== "bar") redirect("/staff-dashboard")

  return (
    <div className="min-h-screen bg-slate-100">
      {children}
    </div>
  )
}
