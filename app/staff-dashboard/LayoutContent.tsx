"use client"

import { OfflineSyncIndicator } from "@/components/OfflineSyncIndicator"

export function StaffLayoutContent({ 
  children, 
  navigation 
}: { 
  children: React.ReactNode
  navigation: React.ReactNode 
}) {
  return (
    <div className="flex h-[100dvh] bg-gray-50/50">
      {navigation}
      <main className="flex-1 min-w-0 overflow-auto bg-[#f8fafc] pt-[calc(3.5rem+env(safe-area-inset-top))] pb-[calc(3.5rem+env(safe-area-inset-bottom))] md:pt-0 md:pb-0">
        {children}
      </main>
      <OfflineSyncIndicator />
    </div>
  )
}
