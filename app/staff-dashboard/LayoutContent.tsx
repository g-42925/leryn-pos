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
    <div className="flex h-screen bg-gray-50/50">
      {navigation}
      <main className="flex-1 overflow-auto bg-[#f8fafc]">
        {children}
      </main>
      <OfflineSyncIndicator />
    </div>
  )
}
