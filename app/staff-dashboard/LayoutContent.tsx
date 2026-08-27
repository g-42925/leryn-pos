"use client"

import { usePathname } from "next/navigation"

export function StaffLayoutContent({ 
  children, 
  navigation 
}: { 
  children: React.ReactNode
  navigation: React.ReactNode 
}) {
  const pathname = usePathname()
  
  // Kasir view should be full-screen, no sidebar
  const isFullScreen = pathname.startsWith("/staff-dashboard/cashier")
  
  if (isFullScreen) {
    return <main className="min-h-screen bg-[#f8fafc]">{children}</main>
  }

  return (
    <div className="flex h-screen bg-gray-50/50">
      {navigation}
      <main className="flex-1 overflow-auto bg-[#f8fafc]">
        {children}
      </main>
    </div>
  )
}
