"use client"

import React, { useState, useEffect } from "react"
import Link from "next/link"
import { useParams } from "next/navigation"
import { Trash2, PackageOpen, Plus, Loader2, ArrowLeft, RefreshCw, Hash, ArrowUpCircle, ArrowDownCircle, Calendar, List } from "lucide-react"
import useGlobalState from "@/store/global"
import { getInventoryItemsAction, addInventoryItemAction, updateStockAction, getInventoryBatchesAction, updateInventoryItemCostAction, setReorderPointAction } from "@/app/actions/manage-inventory"
import { getBranchesAction } from "@/app/actions/manage-branch"
import { PREDEFINED_CONVERSIONS } from "@/lib/unit-conversions"

function StockManager({ item, accountId, onUpdate, disabled }: { item: any; accountId: string; onUpdate: () => void; disabled?: boolean }) {
  const [loading, setLoading] = useState(false)
  const [mode, setMode] = useState<'in' | 'out' | null>(null)
  const [amount, setAmount] = useState("")
  const [expirationDate, setExpirationDate] = useState("")
  const [source, setSource] = useState("")

  const handleApply = async () => {
    const val = Number(amount)
    if (!mode || isNaN(val) || val <= 0) return
    if (mode === 'in' && !source.trim()) {
      alert("Sumber penerimaan wajib diisi");
      return;
    }
    setLoading(true)
    const result = await updateStockAction(item._id, accountId, mode, val, mode === 'in' ? expirationDate : undefined, source.trim() || undefined)
    if (result.success) {
      setMode(null)
      setAmount("")
      setExpirationDate("")
      setSource("")
      onUpdate()
    } else {
      alert(result.message)
    }
    setLoading(false)
  }

  if (mode) {
    return (
      <div className="flex flex-col gap-2 min-w-[220px]">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="number"
            value={amount}
            onChange={e => setAmount(e.target.value)}
            className="w-24 px-2 py-1.5 text-sm border border-slate-300 dark:border-slate-700 dark:bg-slate-800 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500 shrink-0"
            placeholder={`Jml (${mode === 'in' ? item.stockUnit : item.usageUnit})`}
            autoFocus
            disabled={loading}
          />
          {mode === 'in' && item.hasExpiry !== false && (
            <input
              type="date"
              value={expirationDate}
              onChange={e => setExpirationDate(e.target.value)}
              className="w-32 px-2 py-1.5 text-sm border border-slate-300 dark:border-slate-700 dark:bg-slate-800 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500 shrink-0"
              placeholder="Kedaluwarsa"
              title="Tanggal Kedaluwarsa (opsional)"
              disabled={loading}
            />
          )}
        </div>
        {mode === 'in' && (
          <input
            type="text"
            value={source}
            onChange={e => setSource(e.target.value)}
            className="w-full px-2 py-1.5 text-sm border border-slate-300 dark:border-slate-700 dark:bg-slate-800 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500"
            placeholder="Sumber Penerimaan"
            title="Sumber Penerimaan (wajib)"
            disabled={loading}
            required
          />
        )}
        {mode === 'out' && (
          <input
            type="text"
            value={source}
            onChange={e => setSource(e.target.value)}
            className="w-full px-2 py-1.5 text-sm border border-slate-300 dark:border-slate-700 dark:bg-slate-800 rounded-md focus:outline-none focus:ring-2 focus:ring-rose-400"
            placeholder="Penyebab (opsional)"
            disabled={loading}
          />
        )}
        <div className="flex items-center gap-2">
          <button onClick={handleApply} disabled={loading} className="px-3 py-1.5 bg-indigo-600 text-white rounded-md text-sm font-medium hover:bg-indigo-700 disabled:opacity-50 transition-colors shadow-sm">
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : "OK"}
          </button>
          <button onClick={() => { setMode(null); setAmount(""); setExpirationDate(""); setSource(""); }} disabled={loading} className="px-3 py-1.5 bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 font-medium rounded-md text-sm hover:bg-slate-300 dark:hover:bg-slate-600 disabled:opacity-50 transition-colors shadow-sm">
            Batal
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-3">
      <div className="flex items-center gap-1">
        <button
          onClick={() => setMode('in')}
          disabled={disabled}
          className="p-1.5 bg-emerald-50 dark:bg-emerald-500/10 hover:bg-emerald-100 dark:hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 rounded-md transition-colors border border-emerald-200 dark:border-emerald-500/30 shadow-sm disabled:opacity-30"
          title={disabled ? "" : "Tambah Stock (IN)"}
        >
          <ArrowUpCircle size={18} />
        </button>
        <button
          onClick={() => setMode('out')}
          disabled={disabled}
          className="p-1.5 bg-rose-50 dark:bg-rose-500/10 hover:bg-rose-100 dark:hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 rounded-md transition-colors border border-rose-200 dark:border-rose-500/30 shadow-sm disabled:opacity-30"
          title={disabled ? "" : "Kurangi Stock (OUT)"}
        >
          <ArrowDownCircle size={18} />
        </button>
      </div>
    </div>
  )
}

export default function ManageInventoryItemsPage() {
  const { accountId, role, branch: userBranch, hasHydrated, permission } = useGlobalState()
  const isSuperadmin = role === 'superadmin'
  const canManageInventory = isSuperadmin || (permission && permission.includes("mengelola inventory"))
  const params = useParams()
  const inventoryTypeId = params.id as string

  const [typeInfo, setTypeInfo] = useState<any>(null)
  const [items, setItems] = useState<any[]>([])
  const [branches, setBranches] = useState<any[]>([])
  const [loading, setLoading] = useState(true)

  const [name, setName] = useState("")
  const [stockUnit, setStockUnit] = useState("KG")
  const [isContinuousWeight, setIsContinuousWeight] = useState(false)
  const [hasExpiry, setHasExpiry] = useState(true)
  const [costPerUsageUnit, setCostPerUsageUnit] = useState("")
  const [branchId, setBranchId] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState("")

  const [expandedItemId, setExpandedItemId] = useState<string | null>(null)
  const [itemBatches, setItemBatches] = useState<any[]>([])
  const [loadingBatches, setLoadingBatches] = useState(false)

  const loadData = async () => {
    if (!accountId || !inventoryTypeId) return
    setLoading(true)
    setError("")
    try {
      const data = await getInventoryItemsAction(inventoryTypeId, accountId)
      if (data.success) {
        setTypeInfo(data.type)
        setItems(data.items || [])
      } else {
        setError(data.message || "Gagal memuat data")
      }
    } catch (e: any) {
      console.error(e)
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }

  const handleViewBatches = async (itemId: string) => {
    if (expandedItemId === itemId) {
      setExpandedItemId(null)
      return
    }

    setExpandedItemId(itemId)
    setLoadingBatches(true)
    try {
      const result = await getInventoryBatchesAction(itemId, accountId!)
      if (result.success) {
        setItemBatches(result.data)
      } else {
        alert(result.message)
      }
    } catch (e: any) {
      console.error(e)
    } finally {
      setLoadingBatches(false)
    }
  }

  useEffect(() => {
    if (hasHydrated && accountId && inventoryTypeId) {
      loadData()
      getBranchesAction(accountId).then(res => {
        if (res.success) setBranches(res.data || [])
      })
      if (!isSuperadmin && userBranch) {
        setBranchId(userBranch)
      }
    } else if (hasHydrated && (!accountId || !inventoryTypeId)) {
      setLoading(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accountId, inventoryTypeId, hasHydrated, isSuperadmin, userBranch])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim() || !stockUnit || !branchId) {
      setError("Nama, satuan, dan cabang wajib diisi.")
      return
    }
    setSubmitting(true)
    setError("")

    const result = await addInventoryItemAction(inventoryTypeId, accountId, name, stockUnit, branchId, hasExpiry, isContinuousWeight, Number(costPerUsageUnit) || 0)
    if (result.success) {
      setName("")
      setStockUnit("KG")
      setCostPerUsageUnit("")
      if (!(!isSuperadmin && userBranch)) setBranchId("")
      loadData()
    } else {
      setError(result.message)
    }
    setSubmitting(false)
  }

  if (!hasHydrated || loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-slate-50 dark:bg-slate-950">
        <Loader2 className="animate-spin w-10 h-10 text-indigo-600" />
      </div>
    )
  }

  if (!accountId) {
    return (
      <div className="p-10 text-center text-red-500 font-bold">
        Error: Account ID tidak ditemukan. Harap login ulang.
      </div>
    )
  }

  return (
    <main className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-50 p-6 sm:p-10 font-sans w-full">
      <div className="max-w-6xl mx-auto space-y-8">
        <header className="flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <Link href="/admin-dashboard/manage-inventory" className="text-sm font-medium text-slate-500 hover:text-indigo-600 transition-colors flex items-center">
                <ArrowLeft size={16} className="mr-1" /> Kembali ke Jenis Inventory
              </Link>
            </div>
            <h1 className="text-4xl font-extrabold tracking-tight">
              {typeInfo ? typeInfo.name : "Item Inventory"}
            </h1>
            <p className="text-slate-500 dark:text-slate-400 mt-2">Kelola daftar barang, satuan, dan penyesuaian stock (in/out) di sini.</p>
          </div>
          <div className="flex gap-4">
            <Link
              href={`/admin-dashboard/inventory-transactions`}
              className="h-10 px-4 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl flex items-center justify-center text-slate-700 dark:text-slate-200 font-medium hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors shadow-sm"
            >
              <List size={18} className="mr-2" /> Riwayat Transaksi
            </Link>
            <div className="h-14 w-14 bg-gradient-to-tr from-indigo-500 to-purple-500 rounded-2xl flex items-center justify-center text-white shadow-lg shrink-0 transform -rotate-3">
              <PackageOpen size={28} />
            </div>
          </div>
        </header>

        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm relative">
          {!canManageInventory && (
            <div className="absolute inset-0 z-10 bg-white/60 dark:bg-slate-900/60 backdrop-blur-[1px] rounded-2xl flex items-center justify-center">
              <div className="bg-slate-800 text-white px-6 py-3 rounded-xl shadow-xl font-medium flex items-center gap-2">
                <span className="text-xl">🔒</span> Anda tidak memiliki izin untuk mengelola inventory.
              </div>
            </div>
          )}
          {error && <div className="mb-4 text-red-500 text-sm font-medium">{error}</div>}
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            {/* Toggles row */}
            <div className="flex flex-wrap items-center gap-3">
              {/* Toggle continuous weight */}
              <div className="flex items-center gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setIsContinuousWeight(prev => !prev)}
                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors duration-200 focus:outline-none ${isContinuousWeight
                    ? 'bg-indigo-600'
                    : 'bg-slate-300 dark:bg-slate-600'
                    }`}
                  role="switch"
                  aria-checked={isContinuousWeight}
                  id="toggle-continuous-weight"
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform duration-200 ${isContinuousWeight ? 'translate-x-6' : 'translate-x-1'
                      }`}
                  />
                </button>
                <label htmlFor="toggle-continuous-weight" className="text-sm font-semibold text-slate-700 dark:text-slate-200 cursor-pointer select-none">
                  Continuous Weight
                </label>
              </div>

              {/* Toggle has expiry */}
              <div className="flex items-center gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setHasExpiry(prev => !prev)}
                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors duration-200 focus:outline-none ${hasExpiry
                    ? 'bg-amber-500'
                    : 'bg-slate-300 dark:bg-slate-600'
                    }`}
                  role="switch"
                  aria-checked={hasExpiry}
                  id="toggle-has-expiry"
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform duration-200 ${hasExpiry ? 'translate-x-6' : 'translate-x-1'
                      }`}
                  />
                </button>
                <label htmlFor="toggle-has-expiry" className="text-sm font-semibold text-slate-700 dark:text-slate-200 cursor-pointer select-none">
                  Has Expired Date
                </label>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="flex flex-col lg:col-span-1">
                <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Nama Barang</label>
                <input
                  type="text"
                  placeholder="Contoh: Daging Ayam, Kopi"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent focus:ring-2 focus:ring-indigo-500 outline-none transition-all"
                  required
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Satuan Stock</label>
                {isContinuousWeight ? (
                  <select
                    value={stockUnit}
                    onChange={(e) => setStockUnit(e.target.value)}
                    className="w-full px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent focus:ring-2 focus:ring-indigo-500 outline-none transition-all appearance-none"
                    required
                  >
                    {Object.keys(PREDEFINED_CONVERSIONS).map((unit) => (
                      <option key={unit} value={unit} className="dark:bg-slate-900">
                        {PREDEFINED_CONVERSIONS[unit].label} ({unit})
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    placeholder="Contoh: Pcs, Porsi, Botol"
                    value={stockUnit}
                    onChange={(e) => setStockUnit(e.target.value)}
                    className="w-full px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent focus:ring-2 focus:ring-indigo-500 outline-none transition-all"
                    required
                  />
                )}
              </div>
              {isContinuousWeight ? (
                <>
                  <div className="flex flex-col gap-1">
                    <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Equivalent Unit</label>
                    <div className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 font-medium">
                      {PREDEFINED_CONVERSIONS[stockUnit]?.usageUnit || "-"}
                    </div>
                  </div>
                </>
              ) : (
                <div className="flex flex-col gap-1">
                  <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Satuan Penggunaan</label>
                  <div className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 text-sm flex items-center gap-2">
                    <span className="text-base">🔗</span>
                    <span>{stockUnit || <span className="italic">Sama dengan satuan stock</span>}</span>
                  </div>
                </div>
              )}
              <div className="flex flex-col gap-1">
                <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Harga Pokok / Satuan Penggunaan</label>
                <div className="relative">
                  <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 text-sm font-medium">Rp</span>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    inputMode="decimal"
                    placeholder="0"
                    value={costPerUsageUnit}
                    onChange={(e) => setCostPerUsageUnit(e.target.value)}
                    className="w-full pl-12 pr-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent focus:ring-2 focus:ring-indigo-500 outline-none transition-all tabular-nums"
                  />
                </div>
                <p className="text-xs text-slate-400">Dipakai untuk menghitung HPP tiap porsi menu.</p>
              </div>
              {isSuperadmin ? (
                <div className="flex flex-col gap-1">
                  <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Cabang</label>                  <select
                    value={branchId}
                    onChange={(e) => setBranchId(e.target.value)}
                    className="w-full px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent focus:ring-2 focus:ring-indigo-500 outline-none transition-all appearance-none"
                    required
                  >
                    <option value="" disabled className="dark:bg-slate-900">Pilih Cabang</option>
                    {branches.map(b => (
                      <option key={b._id} value={b._id} className="dark:bg-slate-900">{b.name}</option>
                    ))}
                  </select>
                </div>
              ) : (
                <></>
              )}
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={submitting}
                className="px-6 py-3 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-xl font-semibold transition-all flex items-center justify-center gap-2 whitespace-nowrap"
              >
                {submitting ? <Loader2 className="animate-spin w-5 h-5" /> : <Plus className="w-5 h-5" />}
                <span>Tambah Item</span>
              </button>
            </div>
          </form>
        </section>

        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold">Daftar Item & Stock ({items.length})</h2>
            <button onClick={loadData} className="text-indigo-600 hover:text-indigo-700 flex items-center gap-1 text-sm font-medium transition-colors">
              <RefreshCw size={16} /> <span>Refresh</span>
            </button>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm">
            {items.length === 0 ? (
              <div className="py-16 text-center text-slate-500 dark:text-slate-400">
                Belum ada item yang ditambahkan ke kategori ini.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[600px]">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800">
                      <th className="pr-6 py-4 pl-6 font-semibold text-slate-500 dark:text-slate-400">Nama Barang</th>
                      {isSuperadmin && <th className="px-6 py-4 font-semibold text-slate-500 dark:text-slate-400 w-1/6">Cabang</th>}
                      <th className="px-6 py-4 font-semibold text-slate-500 dark:text-slate-400 w-1/6">Satuan</th>
                      <th className="px-6 py-4 font-semibold text-slate-500 dark:text-slate-400 w-1/6">Satuan penggunaan</th>
                      <th className="px-6 py-4 font-semibold text-slate-500 dark:text-slate-400 w-[140px]">HPP / Satuan</th>
                      <th className="px-6 py-4 font-semibold text-slate-500 dark:text-slate-400 w-[140px]">Batas min.</th>
                      <th className="px-6 py-4 font-semibold text-slate-500 dark:text-slate-400 w-[200px]">Sisa Stock</th>
                      <th className="px-6 py-4 font-semibold text-slate-500 dark:text-slate-400 w-[200px]">...</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {(isSuperadmin ? items : items.filter(i => String(i.branchId) === userBranch)).map((item) => (
                      <React.Fragment key={item._id}>
                        <tr className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                          <td className="pr-6 py-4 pl-6 font-medium">
                            <div className="flex flex-col gap-1">
                              <div className="flex items-center gap-2">
                                <span>{item.name}</span>
                              </div>
                            </div>
                          </td>
                          {isSuperadmin && (
                            <td className="px-6 py-4">
                              <span className="inline-flex items-center px-2.5 py-1 rounded-md text-sm font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                                {branches.find(b => b._id === String(item.branchId))?.name || 'N/A'}
                              </span>
                            </td>
                          )}
                          <td className="px-6 py-4">
                            <div className="flex flex-col items-start gap-1">
                              <span className="inline-flex items-center px-2.5 py-1 rounded-md text-sm font-medium bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                                <span className="text-xs uppercase mr-1 text-slate-400 font-bold">{item.stockUnit}</span>
                              </span>
                            </div>
                          </td>
                          <td className="px-6 py-4">
                            <div className="flex flex-col items-start gap-1">
                              <span className="inline-flex items-center px-2.5 py-1 rounded-md text-sm font-medium bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                                <span className="text-xs uppercase mr-1 text-slate-400 font-bold">{item.usageUnit}</span>
                              </span>
                            </div>
                          </td>
                          <td className="px-6 py-4">
                            <div className="flex items-center gap-1">
                              <span className="text-xs text-slate-400 font-medium">Rp</span>
                              <input
                                type="number"
                                min={0}
                                step="any"
                                inputMode="decimal"
                                defaultValue={item.costPerUsageUnit ?? 0}
                                disabled={!canManageInventory}
                                aria-label={`Harga pokok per ${item.usageUnit} untuk ${item.name}`}
                                onBlur={async (e) => {
                                  const next = Number(e.target.value)
                                  const prev = Number(item.costPerUsageUnit ?? 0)
                                  if (!Number.isFinite(next) || next < 0) {
                                    e.target.value = String(prev)
                                    return
                                  }
                                  if (next === prev) return
                                  const res = await updateInventoryItemCostAction(item._id, accountId!, next)
                                  if (!res.success) {
                                    setError(res.message || "Gagal menyimpan harga pokok.")
                                    e.target.value = String(prev)
                                  }
                                }}
                                className="w-24 px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm tabular-nums focus:ring-2 focus:ring-indigo-500 outline-none disabled:opacity-60 disabled:cursor-not-allowed"
                              />
                            </div>
                          </td>
                          <td className="px-6 py-4">
                            <div className="flex items-center gap-1">
                              <input
                                type="number"
                                min={0}
                                step="any"
                                inputMode="decimal"
                                defaultValue={item.reorderPoint ?? 0}
                                disabled={!canManageInventory}
                                aria-label={`Batas minimum stok untuk ${item.name}`}
                                onBlur={async (e) => {
                                  const next = Number(e.target.value)
                                  const prev = Number(item.reorderPoint ?? 0)
                                  if (!Number.isFinite(next) || next < 0) {
                                    e.target.value = String(prev)
                                    return
                                  }
                                  if (next === prev) return
                                  const res = await setReorderPointAction(item._id, accountId!, next)
                                  if (!res.success) {
                                    setError(res.message || "Gagal menyimpan batas minimum.")
                                    e.target.value = String(prev)
                                  }
                                }}
                                className="w-24 px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm tabular-nums focus:ring-2 focus:ring-indigo-500 outline-none disabled:opacity-60 disabled:cursor-not-allowed"
                              />
                            </div>
                          </td>
                          <td className="px-6 py-4">
                            {item.isContinuousWeight ? (
                              <>
                                <span className="font-bold text-lg">{item.stockQty ? Number(item.stockQty).toFixed(2) : 0} <span className="text-sm font-medium text-slate-500">{item.stockUnit}</span></span>
                              </>
                            ) : (
                              <>
                                <span className="font-bold text-lg">{item.stockQty ? Number(item.stockQty) : 0} <span className="text-sm font-medium text-slate-500">{item.stockUnit}</span></span>
                              </>
                            )}
                          </td>
                          <td className="px-6 py-4">
                            <StockManager
                              item={item}
                              accountId={accountId!}
                              onUpdate={() => {
                                loadData();
                                if (expandedItemId === item._id) {
                                  handleViewBatches(item._id); // reload batches too
                                }
                              }}
                              disabled={!canManageInventory}
                            />
                          </td>
                        </tr>
                        {expandedItemId === item._id && item.hasExpiry !== false && (
                          <tr className="bg-slate-50/50 dark:bg-slate-900/50 border-b border-slate-200 dark:border-slate-800">
                            <td colSpan={isSuperadmin ? 7 : 6} className="px-6 py-4">
                              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-sm">
                                <h4 className="text-sm font-bold mb-3 flex items-center gap-2">
                                  <PackageOpen size={16} /> Batch Aktif
                                </h4>
                                {loadingBatches ? (
                                  <div className="flex items-center justify-center p-4">
                                    <Loader2 className="w-5 h-5 animate-spin text-indigo-600" />
                                  </div>
                                ) : itemBatches.length === 0 ? (
                                  <div className="text-sm text-slate-500 dark:text-slate-400 p-2 text-center border border-dashed border-slate-300 dark:border-slate-700 rounded-lg">
                                    Tidak ada batch aktif untuk item ini.
                                  </div>
                                ) : (
                                  <div className="overflow-x-auto">
                                    <table className="w-full text-sm text-left">
                                      <thead>
                                        <tr className="text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-700">
                                          <th className="pb-2 font-medium">No. Batch</th>
                                          <th className="pb-2 font-medium">Masuk (Sisa)</th>
                                          <th className="pb-2 font-medium">Tanggal Kedaluwarsa</th>
                                        </tr>
                                      </thead>
                                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800/50">
                                        {itemBatches.map(batch => (
                                          <tr key={batch._id}>
                                            <td className="py-2 font-medium">{batch.batchNumber}</td>
                                            <td className="py-2">
                                              {batch.currentUsageQty} <span className="text-xs text-slate-500">{item.usageUnit}</span>
                                            </td>
                                            <td className="py-2">
                                              {batch.expirationDate ? (
                                                <span className="flex items-center gap-1 text-amber-600 dark:text-amber-500">
                                                  <Calendar size={14} />
                                                  {new Date(batch.expirationDate).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })}
                                                </span>
                                              ) : (
                                                <span className="text-slate-400">-</span>
                                              )}
                                            </td>
                                          </tr>
                                        ))}
                                      </tbody>
                                    </table>
                                  </div>
                                )}
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>
      </div>
    </main>
  )
}
