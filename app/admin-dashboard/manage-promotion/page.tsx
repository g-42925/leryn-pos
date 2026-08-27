"use client"

import { useState, useEffect } from "react"
import Link from "next/link"
import { Tag, Plus, Loader2, RefreshCw, Trash2, CheckCircle2, XCircle, Percent, Banknote, Store } from "lucide-react"
import useGlobalState from "@/store/global"
import { getPromotionsAction, addPromotionAction, togglePromotionAction, deletePromotionAction } from "@/app/actions/manage-promotion"
import { getBranchesAction } from "@/app/actions/manage-branch"

export default function ManagePromotionPage() {
  const { accountId, role, branch: userBranch, hasHydrated } = useGlobalState()
  const isSuperadmin = role === 'superadmin'

  const [branches, setBranches] = useState<any[]>([])
  const [promotions, setPromotions] = useState<any[]>([])
  const [loading, setLoading] = useState(true)

  // Form State
  const [name, setName] = useState("")
  const [branchId, setBranchId] = useState("")
  const [description, setDescription] = useState("")
  const [code, setCode] = useState("")
  const [discountType, setDiscountType] = useState("percentage")
  const [discountValue, setDiscountValue] = useState<number | "">("")
  const [applyTo, setApplyTo] = useState("entire_bill")
  const [minPurchaseAmount, setMinPurchaseAmount] = useState<number | "">(0)
  const [maxDiscountAmount, setMaxDiscountAmount] = useState<number | "">(0)

  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState("")
  const [successMsg, setSuccessMsg] = useState("")

  const loadData = async () => {
    if (!accountId) return
    setLoading(true)
    try {
      const branchesResult = await getBranchesAction(accountId)
      if (branchesResult.success) {
        setBranches(branchesResult.data || [])
      }

      // Initial load: if user has a branch, or if superadmin selected one. 
      // For superadmin, let's just load promotions if a branch is selected.
    } catch (e: any) {
      console.error(e)
    } finally {
      setLoading(false)
    }
  }

  const loadPromotions = async (bId: string) => {
    if (!accountId || !bId) {
      setPromotions([])
      return
    }
    try {
      const result = await getPromotionsAction(accountId, bId)
      if (result.success) {
        setPromotions(result.data || [])
      }
    } catch (error) {
      console.error(error)
    }
  }

  useEffect(() => {
    if (hasHydrated && accountId) {
      loadData()
      if (!isSuperadmin && userBranch) {
        setBranchId(userBranch)
        loadPromotions(userBranch)
      }
    } else if (hasHydrated && !accountId) {
      setLoading(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accountId, userBranch, hasHydrated, isSuperadmin])

  useEffect(() => {
    if (branchId) {
      loadPromotions(branchId)
    }
  }, [branchId])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim() || discountValue === "" || !branchId) {
      setError("Nama, cabang, dan nilai diskon wajib diisi!")
      setSuccessMsg("")
      return
    }

    setSubmitting(true)
    setError("")
    setSuccessMsg("")

    const result = await addPromotionAction(accountId, branchId, {
      name,
      description,
      code,
      discountType,
      discountValue: Number(discountValue),
      applyTo,
      minPurchaseAmount: Number(minPurchaseAmount) || 0,
      maxDiscountAmount: Number(maxDiscountAmount) || 0,
    })

    if (result.success) {
      setName("")
      setDescription("")
      setCode("")
      setDiscountValue("")
      setMinPurchaseAmount(0)
      setMaxDiscountAmount(0)
      setSuccessMsg("Promo berhasil ditambahkan!")
      loadPromotions(branchId)
    } else {
      setError(result.message)
    }
    setSubmitting(false)

    if (result.success) {
      setTimeout(() => setSuccessMsg(""), 3000)
    }
  }

  const handleToggle = async (id: string, currentStatus: boolean) => {
    const res = await togglePromotionAction(accountId, id, !currentStatus)
    if (res.success && branchId) loadPromotions(branchId)
  }

  const handleDelete = async (id: string) => {
    if (!confirm("Hapus promo ini secara permanen?")) return
    const res = await deletePromotionAction(accountId, id)
    if (res.success && branchId) loadPromotions(branchId)
  }

  if (!hasHydrated || loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-slate-50 dark:bg-slate-950">
        <Loader2 className="animate-spin w-10 h-10 text-emerald-600" />
      </div>
    )
  }

  if (!accountId) {
    return (
      <div className="p-10 text-center text-red-500 font-bold">
        Error: Silakan login terlebih dahulu.
      </div>
    )
  }

  return (
    <main className="min-h-screen relative overflow-hidden bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-50 p-6 sm:p-10 font-sans">
      {/* Background Decor */}
      <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] rounded-full bg-pink-500/10 dark:bg-pink-500/5 blur-[120px] pointer-events-none" />
      <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] rounded-full bg-rose-500/10 dark:bg-rose-500/5 blur-[120px] pointer-events-none" />

      <div className="max-w-6xl mx-auto space-y-8 relative z-10">
        <header className="flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <Link href="/admin-dashboard" className="text-sm font-medium text-slate-500 hover:text-rose-600 transition-colors">
                &larr; Back to Dashboard
              </Link>
            </div>
            <h1 className="text-4xl font-extrabold tracking-tight">Manage Promotions</h1>
            <p className="text-slate-500 dark:text-slate-400 mt-2">Buat program diskon dan voucher untuk menarik pelanggan.</p>
          </div>
          <div className="h-16 w-16 bg-gradient-to-tr from-pink-500 to-rose-500 rounded-3xl flex items-center justify-center text-white shadow-xl shadow-pink-500/30 shrink-0 transform rotate-6 hover:rotate-12 transition-transform">
            <Tag size={32} />
          </div>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Form Panel */}
          <section className="lg:col-span-1 bg-white/60 dark:bg-slate-900/60 backdrop-blur-xl border border-white/40 dark:border-slate-800/60 rounded-3xl p-6 shadow-xl shadow-slate-200/50 dark:shadow-black/20 h-fit">
            <h2 className="text-xl font-bold mb-6 flex items-center gap-2">
              <Plus className="text-rose-500" /> Tambah Promo
            </h2>
            {error && <div className="mb-4 p-3 bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 rounded-xl text-sm font-medium border border-red-200 dark:border-red-800/50">{error}</div>}
            {successMsg && <div className="mb-4 p-3 bg-emerald-50 dark:bg-emerald-900/20 text-emerald-600 dark:text-emerald-400 rounded-xl text-sm font-medium border border-emerald-200 dark:border-emerald-800/50">{successMsg}</div>}
            
            <form onSubmit={handleSubmit} className="space-y-4">
              
              {isSuperadmin && (
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1">
                    <Store size={14}/> Cabang
                  </label>
                  <select
                    value={branchId}
                    onChange={(e) => setBranchId(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/50 dark:bg-slate-800/50 focus:ring-2 focus:ring-rose-500 outline-none transition-all text-sm font-medium"
                    required
                  >
                    <option value="">-- Pilih Cabang --</option>
                    {branches.map(b => (
                      <option key={b._id} value={b._id}>{b.name}</option>
                    ))}
                  </select>
                </div>
              )}

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Nama Promo</label>
                <input
                  type="text"
                  placeholder="Contoh: Merdeka 17%"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/50 dark:bg-slate-800/50 focus:ring-2 focus:ring-rose-500 outline-none transition-all text-sm font-medium"
                  required
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Kode Voucher (Opsional)</label>
                <input
                  type="text"
                  placeholder="Contoh: HEMAT20K"
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/50 dark:bg-slate-800/50 focus:ring-2 focus:ring-rose-500 outline-none transition-all text-sm font-medium uppercase placeholder:normal-case"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Tipe Diskon</label>
                  <select
                    value={discountType}
                    onChange={(e) => setDiscountType(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/50 dark:bg-slate-800/50 focus:ring-2 focus:ring-rose-500 outline-none transition-all text-sm font-medium appearance-none"
                  >
                    <option value="percentage">Persen (%)</option>
                    <option value="fixed_amount">Nominal (Rp)</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Nilai Potongan</label>
                  <input
                    type="number"
                    placeholder={discountType === 'percentage' ? "10" : "15000"}
                    value={discountValue}
                    onChange={(e) => setDiscountValue(e.target.value ? Number(e.target.value) : "")}
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/50 dark:bg-slate-800/50 focus:ring-2 focus:ring-rose-500 outline-none transition-all text-sm font-medium"
                    required
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Minimal Belanja (Rp)</label>
                <input
                  type="number"
                  placeholder="0 (Tanpa minimal)"
                  value={minPurchaseAmount}
                  onChange={(e) => setMinPurchaseAmount(e.target.value ? Number(e.target.value) : "")}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/50 dark:bg-slate-800/50 focus:ring-2 focus:ring-rose-500 outline-none transition-all text-sm font-medium"
                />
              </div>

              {discountType === 'percentage' && (
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Maksimal Diskon (Rp)</label>
                  <input
                    type="number"
                    placeholder="0 (Tanpa maksimal)"
                    value={maxDiscountAmount}
                    onChange={(e) => setMaxDiscountAmount(e.target.value ? Number(e.target.value) : "")}
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/50 dark:bg-slate-800/50 focus:ring-2 focus:ring-rose-500 outline-none transition-all text-sm font-medium"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={submitting || !branchId}
                className="w-full py-3.5 mt-4 bg-gradient-to-r from-pink-500 to-rose-500 hover:from-pink-600 hover:to-rose-600 disabled:opacity-50 text-white rounded-xl font-bold transition-all flex items-center justify-center gap-2 shadow-lg shadow-pink-500/25"
              >
                {submitting ? <Loader2 className="animate-spin w-5 h-5" /> : <Tag className="w-5 h-5" />}
                <span>Buat Promo</span>
              </button>
            </form>
          </section>

          {/* List Panel */}
          <section className="lg:col-span-2 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold flex items-center gap-2">
                Daftar Promo Cabang Ini
              </h2>
              <button onClick={() => branchId && loadPromotions(branchId)} className="text-slate-500 hover:text-slate-900 dark:hover:text-white flex items-center gap-1.5 text-sm font-medium bg-white dark:bg-slate-800 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 shadow-sm transition-all">
                <RefreshCw size={14} /> <span>Segarkan</span>
              </button>
            </div>

            {!branchId ? (
              <div className="py-20 text-center bg-white/40 dark:bg-slate-900/40 backdrop-blur-md rounded-3xl border border-dashed border-slate-300 dark:border-slate-700">
                <Store className="w-12 h-12 text-slate-300 dark:text-slate-600 mx-auto mb-3" />
                <p className="text-slate-500 dark:text-slate-400 font-medium">Pilih cabang terlebih dahulu untuk melihat promo.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {promotions.length === 0 ? (
                  <div className="col-span-full py-20 text-center bg-white/40 dark:bg-slate-900/40 backdrop-blur-md rounded-3xl border border-dashed border-slate-300 dark:border-slate-700">
                    <Tag className="w-12 h-12 text-slate-300 dark:text-slate-600 mx-auto mb-3" />
                    <p className="text-slate-500 dark:text-slate-400 font-medium">Belum ada promo yang terdaftar.</p>
                  </div>
                ) : (
                  promotions.map((promo) => (
                    <div
                      key={promo._id}
                      className={`relative p-5 rounded-3xl border transition-all duration-300 shadow-sm hover:shadow-xl ${
                        promo.isActive 
                          ? 'bg-white dark:bg-slate-900 border-rose-200/50 dark:border-rose-900/30' 
                          : 'bg-slate-50 dark:bg-slate-900/50 border-slate-200 dark:border-slate-800 opacity-75'
                      }`}
                    >
                      {/* Status Badge */}
                      <div className="absolute top-4 right-4 flex items-center gap-2">
                        <button 
                          onClick={() => handleToggle(promo._id, promo.isActive)}
                          className={`text-xs font-bold px-2.5 py-1 rounded-full flex items-center gap-1 transition-colors ${
                            promo.isActive ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400 hover:bg-emerald-200' : 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400 hover:bg-slate-300'
                          }`}
                        >
                          {promo.isActive ? <><CheckCircle2 size={12}/> Aktif</> : <><XCircle size={12}/> Inaktif</>}
                        </button>
                        <button onClick={() => handleDelete(promo._id)} className="p-1.5 text-slate-400 hover:text-red-500 bg-slate-100 dark:bg-slate-800 rounded-full transition-colors">
                          <Trash2 size={14} />
                        </button>
                      </div>

                      <div className="flex gap-4 mb-4">
                        <div className={`h-12 w-12 rounded-2xl flex items-center justify-center shrink-0 shadow-inner ${
                          promo.discountType === 'percentage' 
                            ? 'bg-purple-100 text-purple-600 dark:bg-purple-900/40 dark:text-purple-400'
                            : 'bg-emerald-100 text-emerald-600 dark:bg-emerald-900/40 dark:text-emerald-400'
                        }`}>
                          {promo.discountType === 'percentage' ? <Percent size={24} /> : <Banknote size={24} />}
                        </div>
                        <div className="pt-1 pr-16">
                          <h3 className="font-bold text-lg leading-tight text-slate-900 dark:text-white truncate">
                            {promo.name}
                          </h3>
                          {promo.code && (
                            <div className="mt-1.5 text-xs font-mono font-bold tracking-widest text-pink-600 dark:text-pink-400 bg-pink-50 dark:bg-pink-900/20 px-2 py-0.5 rounded-md inline-block border border-pink-200/50 dark:border-pink-800/50">
                              {promo.code}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="bg-slate-50 dark:bg-slate-800/50 rounded-xl p-3 text-sm grid grid-cols-2 gap-2 border border-slate-100 dark:border-slate-800">
                        <div>
                          <p className="text-slate-400 text-xs font-semibold uppercase">Potongan</p>
                          <p className="font-bold text-slate-700 dark:text-slate-200">
                            {promo.discountType === 'percentage' 
                              ? `${promo.discountValue}%` 
                              : `Rp ${promo.discountValue.toLocaleString('id-ID')}`}
                          </p>
                        </div>
                        <div>
                          <p className="text-slate-400 text-xs font-semibold uppercase">Min. Belanja</p>
                          <p className="font-bold text-slate-700 dark:text-slate-200">
                            {promo.minPurchaseAmount > 0 ? `Rp ${promo.minPurchaseAmount.toLocaleString('id-ID')}` : 'Tanpa Syarat'}
                          </p>
                        </div>
                        {promo.discountType === 'percentage' && promo.maxDiscountAmount > 0 && (
                          <div className="col-span-2 mt-1 pt-2 border-t border-slate-200 dark:border-slate-700">
                            <p className="text-slate-400 text-xs font-semibold uppercase">Maks. Potongan</p>
                            <p className="font-bold text-slate-700 dark:text-slate-200">
                              Rp {promo.maxDiscountAmount.toLocaleString('id-ID')}
                            </p>
                          </div>
                        )}
                      </div>

                    </div>
                  ))
                )}
              </div>
            )}
          </section>
        </div>
      </div>
    </main>
  )
}
