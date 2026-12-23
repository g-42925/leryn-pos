import { cookies } from "next/headers"
import { redirect } from "next/navigation"
import Link from "next/link"
import { Store, LogOut, AlertTriangle, CheckCircle2 } from "lucide-react"
import AdminMenuGrid from "./AdminMenuGrid"
import DashboardHeader from "./DashboardHeader"
import { getAccountSession, getAdminSession } from "@/lib/auth"
import { SESSION_COOKIE } from "@/lib/session"
import { connectToDatabase } from "@/lib/mongodb"
import { inventoryItem } from "@/model/inventory-item"
import { getMenusAction } from "@/app/actions/manage-menu"
import { getPreparedIngredientsAction } from "@/app/actions/prepared-ingredients"

export default async function AdminDashboard() {
  const account = await getAccountSession()
  const admin = await getAdminSession()

  if (!account) redirect("/login")
  if (!admin || admin.accountId !== account.accountId) redirect("/admin-login")

  await connectToDatabase()
  const lowStockFilter: Record<string, unknown> = {
    accountId: account.accountId,
    reorderPoint: { $gt: 0 },
    $expr: { $lte: ["$usageQty", "$reorderPoint"] },
  }
  if (admin.branchId && admin.role !== "superadmin") lowStockFilter.branchId = admin.branchId

  const lowStock = await inventoryItem
    .find(lowStockFilter)
    .select("name usageQty usageUnit reorderPoint")
    .sort({ usageQty: 1 })
    .limit(5)
    .lean()

  type DashboardMenu = {
    _id: string
    name: string
    price: number
    hpp: number | null
    belowCost: boolean
    branchId?: { _id?: string } | string | null
  }
  const menusRes = await getMenusAction(account.accountId)
  const allMenus = (menusRes.success ? menusRes.data : []) as DashboardMenu[]
  const visibleMenus = allMenus.filter((m) => {
    if (admin.role === "superadmin") return true
    const branchId = typeof m.branchId === "object" && m.branchId ? m.branchId._id : m.branchId
    return !admin.branchId || String(branchId) === String(admin.branchId)
  })
  const belowCostMenus = visibleMenus.filter((m) => m.belowCost)
  const menusErrorMessage = menusRes.success ? null : menusRes.message || "Gagal memuat data menu."

  type DashboardPreparedIngredient = {
    _id: string
    name: string
    unit: string
    usageUnit: string
    price: number
    rawCostPerUsageUnit: number
    belowRawCost: boolean
    sourcePurchaseItem?: { name?: string; usageUnit?: string } | null
  }
  const preparedRes = await getPreparedIngredientsAction(account.accountId)
  const visiblePrepared = (preparedRes.success ? preparedRes.data : []) as DashboardPreparedIngredient[]
  const belowRawCostStocks = visiblePrepared.filter((s) => s.belowRawCost)
  const preparedErrorMessage = preparedRes.success ? null : preparedRes.message || "Gagal memuat data bahan siap pakai."

  async function logout() {
    "use server"
    const cookieStore = await cookies()
    cookieStore.delete(SESSION_COOKIE.admin)
    redirect("/home")
  }

  return (
    <main className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-50 p-6 sm:p-10 font-sans">
      <div className="max-w-6xl mx-auto space-y-8">
        <header className="flex items-center justify-between">
          <DashboardHeader />
          <div className="flex items-center gap-4">
            <form action={logout}>
              <button
                type="submit"
                className="px-4 py-2 bg-white hover:bg-rose-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 dark:hover:bg-slate-800 text-rose-600 dark:text-rose-400 rounded-xl font-semibold transition-colors duration-200 flex items-center gap-2 shadow-sm"
              >
                <LogOut size={20} />
                <span className="hidden sm:inline">Logout</span>
              </button>
            </form>
            <div className="h-16 w-16 bg-gradient-to-tr from-indigo-500 to-purple-500 rounded-full flex items-center justify-center text-white shadow-lg shrink-0">
              <Store size={32} />
            </div>
          </div>
        </header>

        {menusErrorMessage ? (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-2xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-900/20 p-5 text-sm text-rose-900 dark:text-rose-200 shadow-sm"
          >
            <AlertTriangle size={20} className="mt-0.5 shrink-0" aria-hidden="true" />
            <div className="space-y-1">
              <p className="font-semibold">Peringatan harga menu tidak dapat dihitung.</p>
              <p>{menusErrorMessage}</p>
            </div>
          </div>
        ) : belowCostMenus.length > 0 ? (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-2xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-900/20 p-5 text-sm text-amber-900 dark:text-amber-200 shadow-sm"
          >
            <AlertTriangle size={20} className="mt-0.5 shrink-0" aria-hidden="true" />
            <div className="space-y-1">
              <p className="font-semibold">
                {belowCostMenus.length} menu dijual di bawah modal resep.
              </p>
              <ul className="list-disc pl-5 space-y-0.5">
                {belowCostMenus.map((m) => (
                  <li key={String(m._id)}>
                    {m.name} — harga jual Rp {Number(m.price).toLocaleString("id-ID")}, modal Rp {Number(m.hpp).toLocaleString("id-ID")}
                  </li>
                ))}
              </ul>
              <Link
                href="/admin-dashboard/manage-menu"
                className="inline-block mt-2 font-semibold text-amber-800 dark:text-amber-300 underline underline-offset-2 hover:text-amber-950 dark:hover:text-amber-100"
              >
                Kelola Menu
              </Link>
            </div>
          </div>
        ) : (
          <div
            role="status"
            className="flex items-start gap-3 rounded-2xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-900/20 p-5 text-sm text-emerald-900 dark:text-emerald-200 shadow-sm"
          >
            <CheckCircle2 size={20} className="mt-0.5 shrink-0" aria-hidden="true" />
            <p className="font-semibold">
              Semua harga jual menu di atas modal resep ({visibleMenus.length} menu diperiksa).
            </p>
          </div>
        )}

        {preparedErrorMessage ? (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-2xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-900/20 p-5 text-sm text-rose-900 dark:text-rose-200 shadow-sm"
          >
            <AlertTriangle size={20} className="mt-0.5 shrink-0" aria-hidden="true" />
            <div className="space-y-1">
              <p className="font-semibold">Peringatan HPP bahan siap pakai tidak dapat dihitung.</p>
              <p>{preparedErrorMessage}</p>
            </div>
          </div>
        ) : belowRawCostStocks.length > 0 ? (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-2xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-900/20 p-5 text-sm text-amber-900 dark:text-amber-200 shadow-sm"
          >
            <AlertTriangle size={20} className="mt-0.5 shrink-0" aria-hidden="true" />
            <div className="space-y-1">
              <p className="font-semibold">
                {belowRawCostStocks.length} bahan siap pakai HPP-nya di bawah HPP raw stock acuannya.
              </p>
              <ul className="list-disc pl-5 space-y-0.5">
                {belowRawCostStocks.map((s) => (
                  <li key={String(s._id)}>
                    {s.name} — HPP Rp {Number(s.price).toLocaleString("id-ID")}/{s.usageUnit}, HPP raw stock {s.sourcePurchaseItem?.name || "acuan"} Rp {Number(s.rawCostPerUsageUnit).toLocaleString("id-ID")}/{s.sourcePurchaseItem?.usageUnit || s.usageUnit}
                  </li>
                ))}
              </ul>
              <Link
                href="/admin-dashboard/prepared-ingredients"
                className="inline-block mt-2 font-semibold text-amber-800 dark:text-amber-300 underline underline-offset-2 hover:text-amber-950 dark:hover:text-amber-100"
              >
                Kelola Bahan Siap Pakai
              </Link>
            </div>
          </div>
        ) : (
          <div
            role="status"
            className="flex items-start gap-3 rounded-2xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-900/20 p-5 text-sm text-emerald-900 dark:text-emerald-200 shadow-sm"
          >
            <CheckCircle2 size={20} className="mt-0.5 shrink-0" aria-hidden="true" />
            <p className="font-semibold">
              Semua HPP bahan siap pakai di atas HPP raw stock acuannya ({visiblePrepared.length} item diperiksa).
            </p>
          </div>
        )}

        <AdminMenuGrid />
      </div>
    </main>
  )
}