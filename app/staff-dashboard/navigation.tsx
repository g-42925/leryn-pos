"use client"

import Link from "next/link"
import useGlobalState from "@/store/global"

import { usePathname } from "next/navigation"
import { LayoutDashboard, Store, LogOut, Clock, CookingPot, CheckCircle, Package, Wallet, Eye, GlassWater } from "lucide-react"

export function StaffNavigation({ name, branchName, role = "cashier", module: staffModule = "staff" }: { name: string, branchName: string, role?: string, module?: string }) {
  const staffLogout = useGlobalState((s) => s.staffLogout)
  const pathname = usePathname()

  const handleLogout = async () => {
    await staffLogout()
    window.location.href = "/home"
  }

  const allTabs = [
    { label: "Orders", href: "/staff-dashboard/orders/draft", icon: Package, prefix: "/staff-dashboard/orders", modules: ["staff", "waitress"] },
    { label: "Tables", href: "/staff-dashboard/tables", icon: LayoutDashboard, prefix: "/staff-dashboard/tables", modules: ["staff", "waitress"] },
    { label: "Pantau Dapur", href: "/staff-dashboard/kds-monitor", icon: Eye, prefix: "/staff-dashboard/kds-monitor", modules: ["staff", "waitress", "monitor"] },
    { label: "Pantau Bar", href: "/staff-dashboard/bar-monitor", icon: Eye, prefix: "/staff-dashboard/bar-monitor", modules: ["staff", "waitress", "monitor", "bar"] },
    { label: "Shift & Kas", href: "/staff-dashboard/shift", icon: Wallet, prefix: "/staff-dashboard/shift", modules: ["staff", "cashier"] },
    { label: "KDS", href: "/staff-dashboard/kds", icon: CookingPot, prefix: "/staff-dashboard/kds", modules: ["kitchen"] },
    { label: "Bar", href: "/staff-dashboard/bar", icon: GlassWater, prefix: "/staff-dashboard/bar", modules: ["bar"] },
    { label: "Kasir", href: "/staff-dashboard/cashier", icon: Wallet, prefix: "/staff-dashboard/cashier", modules: ["cashier"] },
  ]

  const tabs = allTabs.filter(tab => tab.modules.includes(staffModule))

  return (
    <>
      {/* Desktop sidebar */}
      <div className="hidden md:flex w-64 bg-teal-900 border-r border-teal-800 flex-col h-screen text-white sticky top-0 shrink-0 shadow-2xl">
        <div className="p-6 border-b border-teal-800 bg-teal-950/50">
          <h1 className="text-2xl font-black tracking-tight text-white flex items-center gap-2">
            <span>Leryn</span><span className="text-teal-300">POS</span>
          </h1>
          <div className="mt-4 flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-teal-500/20 flex items-center justify-center font-bold text-teal-300 ring-1 ring-teal-400">
              {name.charAt(0).toUpperCase()}
            </div>
            <div>
              <p className="font-semibold text-sm leading-tight text-white">{name}</p>
              <p className="text-teal-100 text-xs flex items-center gap-1 mt-0.5">
                <Store size={12} /> {branchName}

              </p>
            </div>
          </div>
        </div>

        <div className="flex-1 p-4 space-y-2 overflow-y-auto">
          {tabs.map((tab) => {
            const isActive = pathname.startsWith(tab.prefix)
            return (
              <Link key={tab.href} href={tab.href} className="block">
                <div
                  className={`flex items-center gap-3 px-4 py-3 rounded-2xl transition-all font-medium ${isActive
                    ? "bg-teal-500 text-teal-950 shadow-lg shadow-teal-500/30 scale-100"
                    : "text-teal-100 hover:bg-teal-800/50 hover:text-white"
                    }`}
                >
                  <tab.icon size={18} className={isActive ? "text-teal-950" : "text-teal-400"} />
                  {tab.label}
                </div>
              </Link>
            )
          })}
        </div>

        <div className="p-4 border-t border-teal-800">
          <button onClick={handleLogout} className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-2xl text-red-300 hover:bg-red-500/20 transition-all font-medium ring-1 ring-red-400/20 hover:ring-red-400/50">
            <LogOut size={16} /> Keluar
          </button>
        </div>
      </div>

      {/* Mobile top bar */}
      <header className="md:hidden fixed top-0 inset-x-0 z-40 bg-teal-900 text-white shadow-lg pt-[env(safe-area-inset-top)]">
        <div className="flex items-center justify-between gap-3 px-4 py-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-full bg-teal-500/20 flex items-center justify-center font-bold text-teal-300 ring-1 ring-teal-400 shrink-0">
              {name.charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-black leading-tight truncate">
                Leryn<span className="text-teal-300">POS</span> · {name}
              </p>
              <p className="text-teal-100 text-xs flex items-center gap-1 truncate">
                <Store size={11} className="shrink-0" /> {branchName}
              </p>
            </div>
          </div>
          <button
            onClick={handleLogout}
            aria-label="Keluar"
            className="flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-red-200 ring-1 ring-red-400/30 active:bg-red-500/20 shrink-0 min-h-[44px]"
          >
            <LogOut size={16} /> Keluar
          </button>
        </div>
      </header>

      {/* Mobile bottom navigation */}
      <nav
        aria-label="Navigasi utama"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-teal-900 text-white border-t border-teal-800 shadow-[0_-4px_16px_-6px_rgba(0,0,0,0.35)] pb-[env(safe-area-inset-bottom)]"
      >
        <div className="flex items-stretch">
          {tabs.map((tab) => {
            const isActive = pathname.startsWith(tab.prefix)
            return (
              <Link
                key={tab.href}
                href={tab.href}
                aria-current={isActive ? "page" : undefined}
                className={`flex-1 min-w-0 flex flex-col items-center justify-center gap-1 px-1 h-16 text-[10px] font-semibold text-center transition-colors ${
                  isActive ? "text-teal-300 bg-teal-950/60" : "text-teal-100 active:bg-teal-800/60"
                }`}
              >
                <tab.icon size={20} className="text-teal-300 shrink-0" />
                <span className="text-[10px] leading-tight whitespace-nowrap">{tab.label}</span>
              </Link>
            )
          })}
        </div>
      </nav>
    </>
  )
}
