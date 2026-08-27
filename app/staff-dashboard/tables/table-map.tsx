"use client"

import { useState } from "react"
import { Users, Package } from "lucide-react"
import { OrderModal } from "./order-modal"

interface TableMapProps {
  areas: any[];
  tables: any[];
  menus: any[];
  categories: any[];
  taxes: any[];
  promotions: any[];
  staffId: string;
  branchId: string;
  accountId: string;
}

export function TableMap({ areas, tables, menus, categories, taxes, promotions, staffId, branchId, accountId }: TableMapProps) {
  const [activeAreaId, setActiveAreaId] = useState<string>(areas[0]?._id || "")
  const [selectedTable, setSelectedTable] = useState<any | null>(null)
  const [takeAwayModalOpen, setTakeAwayModalOpen] = useState(false)

  const activeTables = tables.filter((t) => t.tableAreaId === activeAreaId)
  const activeArea = areas.find(a => a._id === activeAreaId)

  return (
    <div className="h-full flex flex-col gap-6">
      {/* Area Tabs */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          {areas.map((area) => (
          <button
            key={area._id}
            onClick={() => setActiveAreaId(area._id)}
            className={`px-6 py-2.5 rounded-xl font-semibold text-sm transition-all shadow-sm ${
              activeAreaId === area._id
                ? "bg-teal-500 text-white shadow-md shadow-teal-500/30 scale-105"
                : "bg-white text-gray-600 border border-gray-200 hover:bg-gray-50"
            }`}
          >
            {area.name}
          </button>
        ))}
        </div>

        <button
          onClick={() => setTakeAwayModalOpen(true)}
          className="px-6 py-2.5 rounded-xl font-bold text-sm bg-orange-500 text-white shadow-md shadow-orange-500/30 hover:bg-orange-600 transition-all flex items-center gap-2"
        >
          <Package size={18} />
          Take Away
        </button>
      </div>

      {/* Map Canvas */}
      <div className="flex-1 border-2 border-dashed border-gray-300 rounded-3xl relative overflow-auto bg-[radial-gradient(#e5e7eb_1px,transparent_1px)] [background-size:20px_20px]">
        {activeTables.map((table) => {
          const isOccupied = table.status === "occupied"
          
          return (
             <div
               key={table._id}
               onClick={() => !isOccupied && setSelectedTable(table)}
               style={{
                 left: table.x,
                 top: table.y,
               }}
               className={`absolute w-28 h-28 rounded-2xl flex flex-col items-center justify-center p-3 shadow-xl transition-transform hover:scale-105 ${isOccupied ? "cursor-not-allowed" : "cursor-pointer"} ring-4 ring-offset-2 ring-transparent ${
                 isOccupied 
                   ? "bg-red-50 text-red-900 border-2 border-red-200 ring-red-100 opacity-80" 
                   : "bg-white text-gray-800 border-2 border-gray-200 ring-teal-50 hover:border-teal-500 hover:text-teal-700"
               }`}
             >
               <div className="font-black text-lg mb-1">{table.name}</div>
               
               <div className={`flex items-center gap-1.5 text-xs font-bold px-2.5 py-1 rounded-full ${
                 isOccupied ? "bg-red-200/50 text-red-700" : "bg-gray-100 text-gray-500"
               }`}>
                 <Users size={12} /> {table.capacity}
               </div>

               <div className={`text-[10px] font-black uppercase tracking-wider mt-2 ${
                  isOccupied ? "text-red-500" : "text-teal-500"
               }`}>
                 {isOccupied ? "Terisi" : "Tersedia"}
               </div>
             </div>
          )
        })}

        {activeTables.length === 0 && (
          <div className="absolute inset-0 flex items-center justify-center text-gray-400 font-medium bg-white/50 backdrop-blur-sm">
            Belum ada meja di area ini
          </div>
        )}
      </div>

      {selectedTable && activeArea && (
        <OrderModal 
          table={selectedTable}
          area={activeArea}
          menus={menus}
          categories={categories}
          taxes={taxes}
          promotions={promotions}
          staffId={staffId}
          branchId={branchId}
          accountId={accountId}
          onClose={() => setSelectedTable(null)}
        />
      )}

      {takeAwayModalOpen && (
        <OrderModal 
          table={{ _id: "", name: "Take Away", capacity: 1 }}
          area={{ _id: "", name: "Tanpa Area" }}
          menus={menus}
          categories={categories}
          taxes={taxes}
          promotions={promotions}
          staffId={staffId}
          branchId={branchId}
          accountId={accountId}
          orderType="take-away"
          onClose={() => setTakeAwayModalOpen(false)}
        />
      )}
    </div>
  )
}

