"use client"

import { useState, useEffect } from "react"
import { saveMasterDataToOffline } from "@/lib/offline-sync"
import { Users, Package, Clock, LogIn } from "lucide-react"
import { OrderModal } from "./order-modal"
import { AddItemsModal } from "./add-items-modal"

interface TableMapProps {
  areas: any[];
  tables: any[];
  menus: any[];
  categories: any[];
  taxes: any[];
  promotions: any[];
  activeShifts: any[];
  toppings: { menuId: string; name: string; price: number }[];
  staffId: string;
  branchId: string;
  accountId: string;
}

export function TableMap({ areas, tables, menus, categories, taxes, promotions, activeShifts, toppings, staffId, branchId, accountId }: TableMapProps) {
  const [activeAreaId, setActiveAreaId] = useState<string>(areas[0]?._id || "")
  const [selectedTable, setSelectedTable] = useState<any | null>(null)
  const [addItemsTable, setAddItemsTable] = useState<any | null>(null)
  const [takeAwayModalOpen, setTakeAwayModalOpen] = useState(false)

  // Cache master data ke IndexedDB untuk mode offline
  useEffect(() => {
    if (menus.length > 0) saveMasterDataToOffline("menus", menus)
    if (areas.length > 0) saveMasterDataToOffline("areas", areas)
    if (tables.length > 0) saveMasterDataToOffline("tables", tables)
    if (taxes.length > 0) saveMasterDataToOffline("taxes", taxes)
    if (promotions.length > 0) saveMasterDataToOffline("promotions", promotions)
  }, [menus, areas, tables, taxes, promotions])

  // ── Shift state: pilih shift saat halaman dimuat ──────────────────────────
  // null = belum dipilih, "" = tidak ada shift aktif
  const [chosenShiftId, setChosenShiftId] = useState<string | null>(
    activeShifts.length === 1 ? activeShifts[0]._id : (activeShifts.length === 0 ? "" : null)
  )
  const [tempShiftId, setTempShiftId] = useState<string>(activeShifts[0]?._id || "")

  const activeTables = tables.filter((t) => t.tableAreaId === activeAreaId)
  const activeArea = areas.find(a => a._id === activeAreaId)
  const chosenShift = activeShifts.find(s => s._id === chosenShiftId)

  // ── Layar: Belum ada shift aktif ──────────────────────────────────────────
  if (chosenShiftId === "") {
    return (
      <div className="h-full flex flex-col items-center justify-center gap-6">
        <div className="w-20 h-20 bg-red-50 text-red-500 rounded-full flex items-center justify-center shadow-inner">
          <Clock size={40} />
        </div>
        <div className="text-center">
          <h2 className="text-2xl font-black text-gray-800 mb-2">Shift Belum Dibuka</h2>
          <p className="text-gray-500 text-sm max-w-xs">
            Kasir belum membuka shift. Pesanan tidak dapat dibuat sebelum shift aktif.
          </p>
        </div>
      </div>
    )
  }

  // ── Layar: Pilih Shift (jika ada lebih dari 1 shift, atau belum dipilih) ──
  const shiftPicker = (
    <div className="h-full flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl shadow-2xl border border-gray-100 p-6 sm:p-10 w-full max-w-[420px] flex flex-col items-center gap-6">
        <div className="w-16 h-16 bg-teal-50 text-teal-600 rounded-full flex items-center justify-center">
          <LogIn size={32} />
        </div>
        <div className="text-center">
          <h2 className="text-2xl font-black text-gray-800 mb-1">Pilih Shift Aktif</h2>
          <p className="text-gray-500 text-sm">
            Setiap pesanan akan dikaitkan dengan shift yang Anda pilih. Nomor pesanan akan berurut sesuai shift.
          </p>
        </div>

        <div className="w-full space-y-3">
          {activeShifts.map((shift: any) => (
            <button
              key={shift._id}
              onClick={() => setTempShiftId(shift._id)}
              className={`w-full flex items-center gap-4 p-4 rounded-2xl border-2 transition-all text-left ${
                tempShiftId === shift._id
                  ? "border-teal-500 bg-teal-50"
                  : "border-gray-100 bg-gray-50 hover:border-gray-300"
              }`}
            >
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${
                tempShiftId === shift._id ? "bg-teal-600 text-white" : "bg-gray-200 text-gray-700"
              }`}>
                <Clock size={18} />
              </div>
              <div>
                <p className={`font-bold text-sm ${tempShiftId === shift._id ? "text-teal-900" : "text-gray-700"}`}>
                  Shift Kasir
                </p>
                <p suppressHydrationWarning className={`text-xs font-medium ${tempShiftId === shift._id ? "text-teal-800" : "text-gray-600"}`}>
                  Dibuka pukul {new Date(shift.openedAt).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })}
                  {" · "}Pesanan ke-{(shift.orderCounter || 0) + 1} berikutnya
                </p>
              </div>
            </button>
          ))}
        </div>

        <button
          disabled={!tempShiftId}
          onClick={() => setChosenShiftId(tempShiftId)}
          className="w-full py-3.5 bg-teal-600 disabled:bg-teal-100 disabled:text-teal-900 text-white font-bold rounded-2xl hover:bg-teal-700 transition-all shadow-lg shadow-teal-600/30"
        >
          Mulai Terima Pesanan
        </button>
      </div>
    </div>
  )

  if (chosenShiftId === null) {
    return shiftPicker
  }

  // ── Layar Utama: Peta Meja ─────────────────────────────────────────────────
  return (
    <div className="h-full flex flex-col gap-4">
      {/* Header bar: info shift aktif + area tabs + take away */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        {/* Shift indicator */}
        <div className="flex items-center gap-2 bg-teal-50 border border-teal-100 rounded-xl px-3 sm:px-4 py-2 shrink-0 min-w-0">
          <div className="w-2 h-2 rounded-full bg-teal-500 animate-pulse shrink-0" />
          <span className="text-teal-700 font-bold text-sm whitespace-nowrap">
            Shift {new Date(chosenShift?.openedAt || 0).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })}
          </span>
          <span className="hidden sm:inline text-teal-700 text-xs font-medium whitespace-nowrap">
            · Pesanan #{String((chosenShift?.orderCounter || 0) + 1).padStart(3, "0")} berikutnya
          </span>
          <details className="ml-auto sm:ml-2">
            <summary
              role="button"
              onClick={(e) => {
                e.preventDefault()
                setChosenShiftId(null)
              }}
              className="list-none cursor-pointer text-xs text-teal-700 hover:text-teal-900 font-semibold underline underline-offset-2 px-2 py-1.5"
            >
              Ganti
            </summary>
            <div className="fixed inset-0 z-50 overflow-auto bg-[#f8fafc]">{shiftPicker}</div>
          </details>
        </div>

        <div className="flex items-center gap-2 flex-1 overflow-x-auto">
          {areas.map((area) => (
            <button
              key={area._id}
              onClick={() => setActiveAreaId(area._id)}
              className={`shrink-0 px-4 sm:px-5 py-2 rounded-xl font-semibold text-sm transition-all shadow-sm ${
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
          className="px-5 py-2 rounded-xl font-bold text-sm bg-orange-500 text-white shadow-md shadow-orange-500/30 hover:bg-orange-600 transition-all flex items-center gap-2 shrink-0"
        >
          <Package size={16} />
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
              onClick={() => (isOccupied ? setAddItemsTable(table) : setSelectedTable(table))}
              style={{ left: table.x, top: table.y }}
              className={`absolute w-28 h-28 rounded-2xl flex flex-col items-center justify-center p-3 shadow-xl transition-transform hover:scale-105 ${
                isOccupied ? "cursor-pointer" : "cursor-pointer"
              } ring-4 ring-offset-2 ring-transparent ${
                isOccupied
                  ? "bg-red-50 text-red-900 border-2 border-red-200 ring-red-100 opacity-80"
                  : "bg-white text-gray-800 border-2 border-gray-200 ring-teal-50 hover:border-teal-500 hover:text-teal-700"
              }`}
            >
              <div className="font-black text-lg mb-1">{table.name}</div>
              <div className={`flex items-center gap-1.5 text-xs font-bold px-2.5 py-1 rounded-full ${
                isOccupied ? "bg-red-100 text-red-800" : "bg-gray-100 text-gray-700"
              }`}>
                <Users size={12} /> {table.capacity}
              </div>
              <div className={`text-[10px] font-black uppercase tracking-wider mt-2 ${
                isOccupied ? "text-red-700" : "text-teal-700"
              }`}>
                {isOccupied ? "Terisi" : "Tersedia"}
              </div>
            </div>
          )
        })}
        {activeTables.length === 0 && (
          <div className="absolute inset-0 flex items-center justify-center text-gray-600 font-medium bg-white/50 backdrop-blur-sm">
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
          shiftId={chosenShiftId}
          staffId={staffId}
          branchId={branchId}
          accountId={accountId}
          toppings={toppings}
          onClose={() => setSelectedTable(null)}
        />
      )}

      {addItemsTable && (
        <AddItemsModal
          table={addItemsTable}
          menus={menus}
          categories={categories}
          toppings={toppings}
          onClose={() => setAddItemsTable(null)}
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
          shiftId={chosenShiftId}
          staffId={staffId}
          branchId={branchId}
          accountId={accountId}
          toppings={toppings}
          orderType="take-away"
          onClose={() => setTakeAwayModalOpen(false)}
        />
      )}
    </div>
  )
}
