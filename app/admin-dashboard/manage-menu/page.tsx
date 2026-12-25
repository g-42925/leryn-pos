"use client"

import { useState, useEffect, useRef, useCallback } from "react"
import Link from "next/link"
import { Utensils, Plus, Loader2, RefreshCw, BookOpen, Edit, X, TriangleAlert } from "lucide-react"
import { isPriceBelowCost } from "@/lib/recipe-cost"
import { orderTypeScopeToAllowed, allowedOrderTypesToScope, allowedOrderTypesLabel } from "@/lib/menu-order-types"
import useGlobalState from "@/store/global"
import { getBranchesAction } from "@/app/actions/manage-branch"
import { getTaxesAction } from "@/app/actions/manage-tax"
import { getMenusAction, getBranchRecipesAction, addMenuAction, getBranchCategoriesAction, addMenuCategoryAction, editMenuAction, toggleMenuAvailabilityAction, getRecipeCostAction } from "@/app/actions/manage-menu"

const formatRupiah = (value: number) =>
  new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(value)

const roundUpTo500 = (value: number) => Math.ceil(value / 500) * 500

export default function ManageMenuPage() {
  const { accountId, role, branch: userBranch, hasHydrated, permission } = useGlobalState()
  const isSuperadmin = role === 'superadmin'

  const [branches, setBranches] = useState<any[]>([])
  const [menus, setMenus] = useState<any[]>([])
  const [recipes, setRecipes] = useState<any[]>([])
  const [loading, setLoading] = useState(true)

  const canAddMenu = isSuperadmin || permission.includes("menambahkan menu")
  const canEditMenu = isSuperadmin || permission.includes("mengubah menu")

  // Edit Modal State
  const [isEditModalOpen, setIsEditModalOpen] = useState(false)
  const [editingMenu, setEditingMenu] = useState<any>(null)
  const [editName, setEditName] = useState("")
  const [editPrice, setEditPrice] = useState<number | "">("")
  const [editTaxIncluded, setEditTaxIncluded] = useState(false)
  const [editOrderScope, setEditOrderScope] = useState<"both" | "dine-in" | "take-away">("both")
  const [editStation, setEditStation] = useState<"kitchen" | "bar">("kitchen")
  const [editCategoryId, setEditCategoryId] = useState("")
  const [editCategories, setEditCategories] = useState<any[]>([])
  const [editingSubmitting, setEditingSubmitting] = useState(false)
  const editDialogRef = useRef<HTMLDivElement>(null)
  const editTriggerRef = useRef<HTMLElement | null>(null)

  // Form State
  const [name, setName] = useState("")
  const [branchId, setBranchId] = useState("")
  const [recipeId, setRecipeId] = useState("")
  const [categoryId, setCategoryId] = useState("")
  const [price, setPrice] = useState<number | "">("")
  const [taxIncluded, setTaxIncluded] = useState<boolean>(false)
  const [orderScope, setOrderScope] = useState<"both" | "dine-in" | "take-away">("both")
  const [station, setStation] = useState<"kitchen" | "bar">("kitchen")
  const [taxes, setTaxes] = useState<any[]>([])
  const [selectedTaxIds, setSelectedTaxIds] = useState<string[] | null>(null) // null = semua pajak akun

  const [editTaxes, setEditTaxes] = useState<any[]>([])
  const [editSelectedTaxIds, setEditSelectedTaxIds] = useState<string[] | null>(null)

  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState("")
  const [loadingRecipes, setLoadingRecipes] = useState(false)
  const [loadingCategories, setLoadingCategories] = useState(false)
  const [categories, setCategories] = useState<any[]>([])

  const [isAddingCategory, setIsAddingCategory] = useState(false)
  const [newCategoryName, setNewCategoryName] = useState("")

  // HPP per porsi dari resep terpilih
  const [recipeCost, setRecipeCost] = useState<any>(null)
  const [loadingRecipeCost, setLoadingRecipeCost] = useState(false)
  const [recipeCostError, setRecipeCostError] = useState("")
  const [marginPercent, setMarginPercent] = useState<number | "">(25)
  const [costReload, setCostReload] = useState(0)

  useEffect(() => {
    if (!recipeId || !accountId) {
      setRecipeCost(null)
      setRecipeCostError("")
      return
    }
    let cancelled = false
    setLoadingRecipeCost(true)
    setRecipeCostError("")
    getRecipeCostAction(recipeId, accountId)
      .then((result) => {
        if (cancelled) return
        if (result.success) {
          setRecipeCost(result.data)
        } else {
          setRecipeCost(null)
          setRecipeCostError(result.message || "Gagal menghitung biaya resep")
        }
      })
      .catch(() => {
        if (!cancelled) setRecipeCostError("Gagal menghitung biaya resep")
      })
      .finally(() => {
        if (!cancelled) setLoadingRecipeCost(false)
      })
    return () => {
      cancelled = true
    }
  }, [recipeId, accountId, costReload])

  const totalHpp = recipeCost?.totalCost || 0
  const suggestedPrice =
    totalHpp > 0 && typeof marginPercent === "number" && marginPercent >= 0 && marginPercent < 100
      ? roundUpTo500(totalHpp / (1 - marginPercent / 100))
      : 0
  const addPriceBelowCost = price !== "" && isPriceBelowCost(price, totalHpp)
  const editPriceBelowCost = !!editingMenu && editPrice !== "" && isPriceBelowCost(editPrice, editingMenu.hpp)
  const visibleMenus = isSuperadmin
    ? menus
    : menus.filter(m => m.branchId?._id === userBranch || m.branchId === userBranch)
  const belowCostMenus = visibleMenus.filter(m => m.belowCost)

  const closeEditModal = useCallback(() => {
    setIsEditModalOpen(false)
    requestAnimationFrame(() => editTriggerRef.current?.focus())
  }, [])

  useEffect(() => {
    if (!isEditModalOpen) return
    editDialogRef.current?.querySelector<HTMLInputElement>('#edit-name')?.focus()
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        closeEditModal()
        return
      }
      if (e.key !== 'Tab' || !editDialogRef.current) return
      const focusables = editDialogRef.current.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      )
      if (focusables.length === 0) return
      const first = focusables[0]
      const last = focusables[focusables.length - 1]
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [isEditModalOpen, closeEditModal])


  const loadData = async () => {
    if (!accountId) return
    setLoading(true)
    try {
      const [branchesResult, menusResult, taxesResult] = await Promise.all([
        getBranchesAction(accountId),
        getMenusAction(accountId),
        getTaxesAction(accountId),
      ])

      if (branchesResult.success) {
        setBranches(branchesResult.data || [])
      }
      if (menusResult.success) {
        setMenus(menusResult.data || [])
      }
      if (taxesResult.success) {
        setTaxes(taxesResult.data || [])
        setEditTaxes(taxesResult.data || [])
      }
    } catch (e: any) {
      console.error(e)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (hasHydrated && accountId) {
      loadData()
      if (!isSuperadmin && userBranch) {
        setBranchId(userBranch)
      }
    } else if (hasHydrated && !accountId) {
      setLoading(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accountId, hasHydrated, isSuperadmin, userBranch])

  // Fetch recipes and categories when branchId changes
  useEffect(() => {
    const fetchBranchData = async () => {
      if (!branchId || !accountId) {
        setRecipes([])
        setCategories([])
        setRecipeId("")
        setCategoryId("")
        return
      }
      // Always reset first so stale data from a previous branch never shows
      setRecipes([])
      setCategories([])
      setRecipeId("")
      setCategoryId("")
      setLoadingRecipes(true)
      setLoadingCategories(true)
      try {
        const [recipesResult, categoriesResult] = await Promise.all([
          getBranchRecipesAction(branchId, accountId),
          getBranchCategoriesAction(branchId, accountId)
        ])
        if (recipesResult.success) {
          setRecipes(recipesResult.data || [])
        }
        if (categoriesResult.success) {
          setCategories(categoriesResult.data || [])
        }
      } catch (e) {
        console.error(e)
      } finally {
        setLoadingRecipes(false)
        setLoadingCategories(false)
      }
    }

    fetchBranchData()
  }, [branchId, accountId])

  const handleAddCategory = async () => {
    if (!newCategoryName.trim() || !branchId || !accountId) return
    setSubmitting(true)
    const result = await addMenuCategoryAction(accountId, branchId, newCategoryName)
    if (result.success) {
      setCategories([...categories, result.data])
      setCategoryId(result.data._id)
      setIsAddingCategory(false)
      setNewCategoryName("")
    } else {
      setError(result.message)
    }
    setSubmitting(false)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim() || !branchId || !categoryId || !recipeId || price === "") {
      setError("Semua field wajib diisi!")
      return
    }

    if (Number(price) < 0) {
      setError("Harga tidak boleh negatif!")
      return
    }

    setSubmitting(true)
    setError("")

    const result = await addMenuAction(accountId, branchId, categoryId, recipeId, name, Number(price), taxIncluded, selectedTaxIds, orderTypeScopeToAllowed(orderScope), station)
    if (result.success) {
      setName("")
      setBranchId("")
      setCategoryId("")
      setRecipeId("")
      setPrice("")
      setTaxIncluded(false)
      setOrderScope("both")
      setStation("kitchen")
      setSelectedTaxIds(null)
      setRecipes([])
      setCategories([])
      loadData()
    } else {
      setError(result.message)
    }
    setSubmitting(false)
  }

  const handleToggleAvailability = async (menu: any) => {
    if (!canEditMenu) return
    const next = menu.isAvailable === false
    setMenus(prev => prev.map(m => (m._id === menu._id ? { ...m, isAvailable: next } : m)))
    const res = await toggleMenuAvailabilityAction(menu._id, accountId, next)
    if (!res.success) {
      setMenus(prev => prev.map(m => (m._id === menu._id ? { ...m, isAvailable: !next } : m)))
      setError(res.message || "Gagal mengubah ketersediaan menu.")
    }
  }

  const handleOpenEdit = async (menu: any) => {
    editTriggerRef.current = document.activeElement as HTMLElement | null
    setEditingMenu(menu)
    setEditName(menu.name)
    setEditPrice(menu.price)
    setEditTaxIncluded(menu.taxIncluded || false)
    setEditOrderScope(allowedOrderTypesToScope(menu.allowedOrderTypes))
    setEditStation(menu.station === "bar" ? "bar" : "kitchen")
    // undefined = belum pernah diatur (pakai semua pajak); array = daftar pajak terpilih
    setEditSelectedTaxIds(menu.taxIds === undefined || menu.taxIds === null ? null : menu.taxIds.map((t: any) => String(t._id ?? t)))
    setEditCategoryId(menu.categoryId?._id || "")
    setIsEditModalOpen(true)

    // Fetch categories for this menu's branch
    const bId = typeof menu.branchId === 'object' ? menu.branchId._id : menu.branchId
    if (bId && accountId) {
      const res = await getBranchCategoriesAction(bId, accountId)
      if (res.success) {
        setEditCategories(res.data || [])
      }
    }
  }

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editName.trim() || editPrice === "" || !editCategoryId) {
      return
    }
    setEditingSubmitting(true)
    const result = await editMenuAction(editingMenu._id, accountId, editName, Number(editPrice), editTaxIncluded, editCategoryId, editSelectedTaxIds, orderTypeScopeToAllowed(editOrderScope), editStation)
    if (result.success) {
      setIsEditModalOpen(false)
      loadData()
    } else {
      alert(result.message)
    }
    setEditingSubmitting(false)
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
        Error: Account ID tidak ditemukan. Harap login ulang.
      </div>
    )
  }

  return (
    <main className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-50 p-6 sm:p-10 font-sans">
      <div className="max-w-5xl mx-auto space-y-8">
        <header className="flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <Link href="/admin-dashboard" className="text-sm font-medium text-slate-500 hover:text-emerald-600 transition-colors">
                &larr; Back to Dashboard
              </Link>
            </div>
            <h1 className="text-4xl font-extrabold tracking-tight">Manage Menu</h1>
            <p className="text-slate-500 dark:text-slate-400 mt-2">Kelola daftar produk/menu dan harganya per cabang.</p>
          </div>
          <div className="h-14 w-14 bg-gradient-to-tr from-emerald-500 to-teal-500 rounded-2xl flex items-center justify-center text-white shadow-lg shrink-0 transform rotate-3">
            <Utensils size={28} />
          </div>
        </header>

        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm relative">
          {!canAddMenu && (
            <div className="absolute inset-0 z-10 bg-white/60 dark:bg-slate-900/60 backdrop-blur-[1px] rounded-2xl flex items-center justify-center">
              <div className="bg-slate-800 text-white px-6 py-3 rounded-xl shadow-xl font-medium flex items-center gap-2">
                <span className="text-xl">🔒</span> Anda tidak memiliki izin untuk menambahkan menu.
              </div>
            </div>
          )}
          <h2 className="text-xl font-bold mb-6">Tambah Menu Baru</h2>
          {error && <div className="mb-4 p-4 bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 rounded-xl text-sm font-medium border border-red-200 dark:border-red-800">{error}</div>}
          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {isSuperadmin && (
                <div className="space-y-2">
                      <label htmlFor="menu-branch" className="text-sm font-semibold text-slate-700 dark:text-slate-300">Pilih Cabang</label>
                  <select
                    id="menu-branch"
                    value={branchId}
                    onChange={(e) => setBranchId(e.target.value)}
                    className="w-full px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent focus:ring-2 focus:ring-emerald-500 outline-none transition-all appearance-none"
                    required
                  >
                    <option value="" disabled className="dark:bg-slate-900">Pilih Cabang</option>
                    {branches.map((b) => (
                      <option key={b._id} value={b._id} className="dark:bg-slate-900">
                        {b.name}
                      </option>
                    ))}
                  </select>
                  {branches.length === 0 && (
                    <p className="text-xs text-emerald-500 mt-1">
                      Anda belum membuat Cabang. <Link href="/admin-dashboard/manage-branch" className="underline font-bold">Buat sekarang</Link>.
                    </p>
                  )}
                </div>
              )}

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label htmlFor="menu-category" className="text-sm font-semibold text-slate-700 dark:text-slate-300">Pilih Kategori</label>
                  {loadingCategories && <Loader2 className="animate-spin w-3 h-3 text-emerald-500" />}
                </div>
                {!isAddingCategory ? (
                  <div className="flex gap-2">
                    <select
                      id="menu-category"
                      value={categoryId}
                      onChange={(e) => setCategoryId(e.target.value)}
                      className="w-full px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent focus:ring-2 focus:ring-emerald-500 outline-none transition-all appearance-none disabled:opacity-50"
                      required
                      disabled={!branchId || loadingCategories}
                    >
                      <option value="" disabled className="dark:bg-slate-900">Pilih Kategori</option>
                      {categories.map((c) => (
                        <option key={c._id} value={c._id} className="dark:bg-slate-900">
                          {c.name}
                        </option>
                      ))}
                    </select>
                    <button type="button" onClick={() => setIsAddingCategory(true)} disabled={!branchId} aria-label="Tambah kategori baru" title="Tambah kategori baru" className="px-4 bg-slate-100 dark:bg-slate-800 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 transition disabled:opacity-50 flex items-center justify-center shrink-0">
                      <Plus className="w-5 h-5" aria-hidden="true" />
                    </button>
                  </div>
                ) : (
                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="Kategori baru..."
                      aria-label="Nama kategori baru"
                      value={newCategoryName}
                      onChange={(e) => setNewCategoryName(e.target.value)}
                      className="w-full px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent focus:ring-2 focus:ring-emerald-500 outline-none transition-all"
                    />
                    <button type="button" onClick={handleAddCategory} disabled={submitting} className="px-4 bg-emerald-600 text-white rounded-xl hover:bg-emerald-700 transition font-medium text-sm disabled:opacity-50">
                      Simpan
                    </button>
                    <button type="button" onClick={() => setIsAddingCategory(false)} disabled={submitting} className="px-4 bg-slate-200 dark:bg-slate-700 rounded-xl hover:bg-slate-300 dark:hover:bg-slate-600 transition font-medium text-sm disabled:opacity-50 text-slate-700 dark:text-slate-200">
                      Batal
                    </button>
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label htmlFor="menu-recipe" className="text-sm font-semibold text-slate-700 dark:text-slate-300">Pilih Resep (Recipe)</label>
                  {loadingRecipes && <Loader2 className="animate-spin w-3 h-3 text-emerald-500" />}
                </div>
                <select
                  id="menu-recipe"
                  value={recipeId}
                  onChange={(e) => setRecipeId(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent focus:ring-2 focus:ring-emerald-500 outline-none transition-all appearance-none disabled:opacity-50"
                  required
                  disabled={!branchId || loadingRecipes}
                >
                  <option value="" disabled className="dark:bg-slate-900">Pilih Resep</option>
                  {recipes.map((r) => (
                    <option key={r._id} value={r._id} className="dark:bg-slate-900">
                      {r.name}
                    </option>
                  ))}
                </select>
                {branchId && recipes.length === 0 && !loadingRecipes && (
                  <p className="text-xs text-amber-500 mt-1 flex items-center gap-1">
                    Cabang ini belum memiliki resep.
                    <Link href="/admin-dashboard/manage-recipe" className="underline font-bold text-emerald-600">Buat Resep</Link>.
                  </p>
                )}
              </div>

              {recipeId && (
                <div
                  aria-live="polite"
                  className="md:col-span-2 rounded-[10px] border border-[#C05621]/25 bg-[#F7F5F0] dark:bg-slate-900 p-4 sm:p-5 space-y-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-[#9A4014] dark:text-orange-400">
                        Kalkulasi Biaya Menu
                      </p>
                      <p className="text-sm text-slate-600 dark:text-slate-400">
                        Modal per porsi dari resep {recipeCost?.recipeName ? <span className="font-semibold text-[#1F2933] dark:text-slate-100">{recipeCost.recipeName}</span> : "terpilih"}
                      </p>
                    </div>
                    {loadingRecipeCost && <Loader2 className="animate-spin w-4 h-4 text-[#C05621] shrink-0" />}
                  </div>

                  {recipeCostError ? (
                    <div className="flex items-center justify-between gap-3 rounded-lg border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-900/20 px-3 py-2 text-sm text-red-700 dark:text-red-300">
                      <span>{recipeCostError}</span>
                      <button
                        type="button"
                        onClick={() => setCostReload((n) => n + 1)}
                        className="shrink-0 font-semibold underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-[#C05621] rounded"
                      >
                        Coba lagi
                      </button>
                    </div>
                  ) : loadingRecipeCost && !recipeCost ? (
                    <div className="space-y-2" aria-hidden="true">
                      <div className="h-8 w-40 rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
                      <div className="h-4 w-full rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
                      <div className="h-4 w-2/3 rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
                    </div>
                  ) : recipeCost ? (
                    <>
                      <div className="flex flex-wrap items-end justify-between gap-3">
                        <div>
                          <p className="text-xs text-slate-500 dark:text-slate-400">Total HPP per porsi</p>
                          <p className="text-2xl sm:text-3xl font-bold tracking-tight text-[#1F2933] dark:text-slate-50 tabular-nums">
                            {formatRupiah(totalHpp)}
                          </p>
                        </div>
                        {recipeCost.breakdown.length === 0 && (
                          <p className="text-sm text-slate-500 dark:text-slate-400">
                            Resep ini belum berisi bahan.{" "}
                            <Link href="/admin-dashboard/manage-recipe" className="font-semibold text-[#9A4014] underline underline-offset-2">
                              Tambah bahan ke resep
                            </Link>
                          </p>
                        )}
                      </div>

                      {recipeCost.breakdown.length > 0 && (
                        <ul className="divide-y divide-[#C05621]/15 dark:divide-slate-800 rounded-lg bg-white/70 dark:bg-slate-950/40 border border-[#C05621]/10">
                          {recipeCost.breakdown.map((row: any, idx: number) => (
                            <li key={idx} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                              <div className="min-w-0">
                                <p className="font-medium text-[#1F2933] dark:text-slate-100 truncate">{row.name}</p>
                                <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                                  {row.quantity} {row.usageUnit} × {formatRupiah(row.unitCost)}
                                </p>
                              </div>
                              <span className="font-semibold text-[#1F2933] dark:text-slate-100 tabular-nums shrink-0">
                                {formatRupiah(row.lineCost)}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}

                      {recipeCost.missingCost.length > 0 && (
                        <p className="text-xs text-amber-700 dark:text-amber-400">
                          HPP per satuan belum diisi untuk: {recipeCost.missingCost.join(", ")}. Modal di atas belum menghitung bahan tersebut.
                        </p>
                      )}
                    </>
                  ) : null}
                </div>
              )}

              <div className="space-y-2">
                <label htmlFor="menu-name" className="text-sm font-semibold text-slate-700 dark:text-slate-300">Nama Menu (Tampil di POS)</label>
                <input
                  id="menu-name"
                  type="text"
                  placeholder="Contoh: Es Kopi Susu Aren (Large)"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent focus:ring-2 focus:ring-emerald-500 outline-none transition-all"
                  required
                />
              </div>

              <div className="space-y-2">
                <label htmlFor="menu-price" className="text-sm font-semibold text-slate-700 dark:text-slate-300">Harga Jual (Rp)</label>
                <input
                  id="menu-price"
                  type="number"
                  placeholder="Contoh: 25000"
                  value={price}
                  onChange={(e) => setPrice(e.target.value ? Number(e.target.value) : "")}
                  min="0"
                  className="w-full px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent focus:ring-2 focus:ring-emerald-500 outline-none transition-all"
                  required
                />
                {addPriceBelowCost && (
                  <p
                    role="status"
                    aria-live="polite"
                    className="mt-2 flex items-start gap-2 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-900/20 px-3 py-2 text-sm text-amber-900 dark:text-amber-200"
                  >
                    <TriangleAlert size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
                    <span>
                      Harga jual {formatRupiah(Number(price))} di bawah modal resep {formatRupiah(totalHpp)} (rugi {formatRupiah(totalHpp - Number(price))} per porsi).
                    </span>
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <label htmlFor="menu-tax-included" className="text-sm font-semibold text-slate-700 dark:text-slate-300">Harga Termasuk Pajak? (Tax Included)</label>
                <select
                  id="menu-tax-included"
                  value={taxIncluded ? "yes" : "no"}
                  onChange={(e) => setTaxIncluded(e.target.value === "yes")}
                  className="w-full px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent focus:ring-2 focus:ring-emerald-500 outline-none transition-all appearance-none"
                  required
                >
                  <option value="no" className="dark:bg-slate-900">Tidak (Belum Termasuk Pajak)</option>
                  <option value="yes" className="dark:bg-slate-900">Ya (Sudah Termasuk Pajak)</option>
                </select>
              </div>

              {taxIncluded === false && (
                <div className="space-y-2 md:col-span-2">
                  <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">Pajak yang Dikenakan</label>
                  {taxes.length === 0 ? (
                    <p className="text-xs text-amber-600 dark:text-amber-400">
                      Belum ada pajak terdaftar. <Link href="/admin-dashboard/manage-tax" className="underline font-bold">Atur pajak</Link>.
                    </p>
                  ) : (
                    <div className="border border-slate-300 dark:border-slate-700 rounded-xl p-4 space-y-2">
                      <label className="flex items-center gap-3 text-sm font-medium cursor-pointer">
                        <input
                          type="radio"
                          name="tax-scope-add"
                          checked={selectedTaxIds === null}
                          onChange={() => setSelectedTaxIds(null)}
                          className="accent-emerald-600 w-4 h-4"
                        />
                        Semua pajak akun ({taxes.map(t => t.name).join(", ") || "tidak ada"})
                      </label>
                      <label className="flex items-center gap-3 text-sm font-medium cursor-pointer">
                        <input
                          type="radio"
                          name="tax-scope-add"
                          checked={selectedTaxIds !== null}
                          onChange={() => setSelectedTaxIds([])}
                          className="accent-emerald-600 w-4 h-4"
                        />
                        Pilih pajak tertentu:
                      </label>
                      {selectedTaxIds !== null && (
                        <div className="pl-7 space-y-1.5">
                          {taxes.map((tax) => (
                            <label key={tax._id} className="flex items-center gap-2 text-sm cursor-pointer">
                              <input
                                type="checkbox"
                                checked={selectedTaxIds.includes(tax._id)}
                                onChange={(e) => {
                                  setSelectedTaxIds(e.target.checked
                                    ? [...selectedTaxIds, tax._id]
                                    : selectedTaxIds.filter(id => id !== tax._id))
                                }}
                                className="accent-emerald-600 w-4 h-4"
                              />
                              {tax.name} ({tax.percentage}%)
                            </label>
                          ))}
                          {selectedTaxIds.length === 0 && (
                            <p className="text-xs text-slate-500 dark:text-slate-400">Tidak ada pajak yang dikenakan untuk menu ini.</p>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
              <div className="space-y-2 md:col-span-2">
                <label htmlFor="menu-order-type" className="text-sm font-semibold text-slate-700 dark:text-slate-300">Tipe Penyajian</label>
                <select
                  id="menu-order-type"
                  value={orderScope}
                  onChange={e => setOrderScope(e.target.value as "both" | "dine-in" | "take-away")}
                  className="w-full px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent focus:ring-emerald-500"
                >
                  <option value="both">Dine In &amp; Take Away</option>
                  <option value="dine-in">Hanya Dine In (makan di tempat)</option>
                  <option value="take-away">Hanya Take Away (dibawa pulang)</option>
                </select>
              </div>
              <div className="space-y-2 md:col-span-2">
                <label htmlFor="menu-station" className="text-sm font-semibold text-slate-700 dark:text-slate-300">Diproses Oleh</label>
                <select
                  id="menu-station"
                  value={station}
                  onChange={e => setStation(e.target.value as "kitchen" | "bar")}
                  className="w-full px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent focus:ring-emerald-500"
                >
                  <option value="kitchen">Kitchen (Makanan)</option>
                  <option value="bar">Bar (Minuman)</option>
                </select>
              </div>
            </div>

            <div className="flex justify-end pt-4">
              <button
                type="submit"
                disabled={submitting || !branchId || !recipeId}
                className="px-8 py-3 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl font-semibold transition-all flex items-center justify-center gap-2 shadow-md hover:shadow-lg"
              >
                {submitting ? <Loader2 className="animate-spin w-5 h-5" /> : <Plus className="w-5 h-5" />}
                <span>Simpan Menu</span>
              </button>
            </div>
          </form>
        </section>

        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold">Daftar Menu Tersedia</h2>
            <button onClick={loadData} className="text-emerald-600 hover:text-emerald-700 flex items-center gap-1 text-sm font-medium transition-colors">
              <RefreshCw size={16} /> <span>Refresh</span>
            </button>
          </div>

          {belowCostMenus.length > 0 && (
            <div role="status" className="flex items-start gap-3 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-900/20 p-4 text-sm text-amber-900 dark:text-amber-200">
              <TriangleAlert size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
              <p>
                <strong className="font-semibold">{belowCostMenus.length} menu dijual di bawah modal resep.</strong>{" "}
                Periksa harga jual atau biaya bahan: {belowCostMenus.map(m => m.name).join(", ")}.
              </p>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {visibleMenus.length === 0 ? (
              <div className="col-span-full py-16 text-center text-slate-500 dark:text-slate-400 border border-dashed border-slate-300 dark:border-slate-700 rounded-2xl">
                Belum ada menu yang terdaftar untuk cabang ini.
              </div>
            ) : (
              visibleMenus.map((menu) => (
                <div
                  key={menu._id}
                  className="group block bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm hover:shadow-xl transition-all hover:border-emerald-500 relative overflow-hidden"
                >
                  <div className="absolute top-0 right-0 w-24 h-24 bg-gradient-to-bl from-emerald-500 to-transparent opacity-10 group-hover:opacity-20 rounded-bl-full transition-opacity" />

                  <div className="flex justify-between items-start mb-4">
                    <div className="h-12 w-12 bg-emerald-100 dark:bg-emerald-900/50 text-emerald-600 dark:text-emerald-400 rounded-xl flex items-center justify-center">
                      <Utensils size={24} />
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <div className="bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400 px-3 py-1 rounded-full text-sm font-bold shadow-sm">
                        Rp {menu.price.toLocaleString('id-ID')}
                      </div>
                      {menu.taxIncluded && (
                        <div className="text-[10px] uppercase font-bold text-slate-400">
                          Tax Inc.
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex justify-between items-start mb-1">
                    <h3 className="text-xl font-bold text-slate-900 dark:text-white">{menu.name}</h3>
                    <button
                      type="button"
                      onClick={() => handleOpenEdit(menu)}
                      disabled={!canEditMenu}
                      aria-label={`Edit menu ${menu.name}`}
                      className="p-2 text-slate-400 hover:text-emerald-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 rounded-lg disabled:opacity-30 disabled:hover:text-slate-400 transition-colors"
                      title={canEditMenu ? "Edit Menu" : "Anda tidak memiliki izin edit"}
                    >
                      <Edit size={18} aria-hidden="true" />
                    </button>
                  </div>
                  <p className="text-sm font-semibold text-emerald-600 dark:text-emerald-400 mb-3">
                    Cabang: {menu.branchId?.name || "Unknown Branch"}
                  </p>
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-3">
                    Penyajian: {allowedOrderTypesLabel(menu.allowedOrderTypes)}
                  </p>
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-3">
                    Diproses oleh:{" "}
                    <span className={`inline-flex items-center rounded-full px-2 py-0.5 font-bold ${menu.station === "bar" ? "bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300" : "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300"}`}>
                      {menu.station === "bar" ? "Bar" : "Kitchen"}
                    </span>
                  </p>

                  {menu.belowCost && (
                    <div className="mb-3 flex items-start gap-2 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-900/20 px-3 py-2 text-sm text-amber-900 dark:text-amber-200">
                      <TriangleAlert size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
                      <span>
                        <strong className="font-semibold">Di bawah modal.</strong>{" "}
                        Harga jual {formatRupiah(menu.price)} lebih rendah dari modal resep {formatRupiah(menu.hpp)} (rugi {formatRupiah(menu.hpp - menu.price)} per porsi).
                      </span>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => handleToggleAvailability(menu)}
                    disabled={!canEditMenu}
                    aria-pressed={menu.isAvailable !== false}
                    title={canEditMenu ? "Tandai menu habis atau tersedia" : "Anda tidak memiliki izin edit"}
                    className={`w-full min-h-[44px] mb-2 rounded-xl border px-4 text-sm font-bold flex items-center justify-between transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${menu.isAvailable !== false
                        ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300"
                        : "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900 dark:bg-rose-900/20 dark:text-rose-300"
                      }`}
                  >
                    <span>{menu.isAvailable !== false ? "Tersedia" : "Habis"}</span>
                    <span
                      aria-hidden="true"
                      className={`h-5 w-9 rounded-full p-0.5 transition-colors ${menu.isAvailable !== false ? "bg-emerald-500" : "bg-slate-300 dark:bg-slate-600"}`}
                    >
                      <span
                        className={`block h-4 w-4 rounded-full bg-white transition-transform ${menu.isAvailable !== false ? "translate-x-4" : "translate-x-0"}`}
                      />
                    </span>
                  </button>

                  <div className="bg-slate-50 dark:bg-slate-800/50 p-3 rounded-xl flex items-center justify-between gap-2 mt-4">
                    <div className="flex items-center gap-2 overflow-hidden">
                      <BookOpen size={16} className="text-slate-400 shrink-0" aria-hidden="true" />
                      <div className="flex flex-col overflow-hidden">
                        {menu.categoryId?.name && (
                          <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 truncate">
                            {menu.categoryId.name}
                          </span>
                        )}
                      </div>
                    </div>
                    {menu.hpp != null && (
                      <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        Modal: {formatRupiah(menu.hpp)}
                      </span>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {isEditModalOpen && editingMenu && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
          onClick={(e) => { if (e.target === e.currentTarget) closeEditModal() }}
        >
          <div
            ref={editDialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-menu-title"
            className="bg-white dark:bg-slate-900 rounded-2xl shadow-xl w-full max-w-md overflow-hidden relative"
          >
            <button
              type="button"
              onClick={closeEditModal}
              aria-label="Tutup dialog edit menu"
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 rounded-lg"
            >
              <X size={24} aria-hidden="true" />
            </button>
            <div className="p-6 border-b border-slate-100 dark:border-slate-800">
              <h3 id="edit-menu-title" className="text-xl font-bold">Edit Menu</h3>
            </div>
            <form onSubmit={handleEditSubmit} className="p-6 space-y-4">
              <div>
                <label htmlFor="edit-name" className="text-sm font-semibold mb-1 block">Nama Menu</label>
                <input id="edit-name" type="text" required value={editName} onChange={e => setEditName(e.target.value)} className="w-full px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent focus:ring-emerald-500" />
              </div>
              <div>
                <label htmlFor="edit-price" className="text-sm font-semibold mb-1 block">Harga (Rp)</label>
                <input id="edit-price" type="number" min="0" required value={editPrice} onChange={e => setEditPrice(e.target.value ? Number(e.target.value) : "")} className="w-full px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent focus:ring-emerald-500" />
                {editingMenu.hpp != null && (
                  <div className="mt-2 space-y-2">
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      Modal resep saat ini: <span className="font-semibold">{formatRupiah(editingMenu.hpp)}</span>
                    </p>
                    {editPriceBelowCost && (
                      <p
                        role="status"
                        aria-live="polite"
                        className="flex items-start gap-2 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-900/20 px-3 py-2 text-sm text-amber-900 dark:text-amber-200"
                      >
                        <TriangleAlert size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
                        <span>
                          Harga jual {formatRupiah(Number(editPrice))} di bawah modal resep {formatRupiah(editingMenu.hpp)} (rugi {formatRupiah(editingMenu.hpp - Number(editPrice))} per porsi).
                        </span>
                      </p>
                    )}
                    {editingMenu.hppMissingCost?.length > 0 && (
                      <p className="text-xs text-amber-700 dark:text-amber-300">
                        Harga belum diketahui untuk bahan: {editingMenu.hppMissingCost.join(", ")}.
                      </p>
                    )}
                  </div>
                )}
              </div>
              <div>
                <label htmlFor="edit-category" className="text-sm font-semibold mb-1 block">Kategori</label>
                <select id="edit-category" required value={editCategoryId} onChange={e => setEditCategoryId(e.target.value)} className="w-full px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent focus:ring-emerald-500">
                  <option value="" disabled>Pilih Kategori</option>
                  {editCategories.map(c => <option key={c._id} value={c._id}>{c.name}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="edit-tax-included" className="text-sm font-semibold mb-1 block">Termasuk Pajak?</label>
                <select id="edit-tax-included" value={editTaxIncluded ? "yes" : "no"} onChange={e => setEditTaxIncluded(e.target.value === "yes")} className="w-full px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent focus:ring-emerald-500">
                  <option value="no">Tidak</option>
                  <option value="yes">Ya</option>
                </select>
              </div>
              {editTaxIncluded === false && (
                <div>
                  <label className="text-sm font-semibold mb-1 block">Pajak yang Dikenakan</label>
                  {editTaxes.length === 0 ? (
                    <p className="text-xs text-amber-600 dark:text-amber-400">Belum ada pajak terdaftar di akun ini.</p>
                  ) : (
                    <div className="border border-slate-300 dark:border-slate-700 rounded-xl p-3 space-y-2">
                      <label className="flex items-center gap-2 text-sm cursor-pointer">
                        <input
                          type="radio"
                          name="tax-scope-edit"
                          checked={editSelectedTaxIds === null}
                          onChange={() => setEditSelectedTaxIds(null)}
                          className="accent-emerald-600 w-4 h-4"
                        />
                        Semua pajak akun
                      </label>
                      <label className="flex items-center gap-2 text-sm cursor-pointer">
                        <input
                          type="radio"
                          name="tax-scope-edit"
                          checked={editSelectedTaxIds !== null}
                          onChange={() => setEditSelectedTaxIds([])}
                          className="accent-emerald-600 w-4 h-4"
                        />
                        Pilih pajak tertentu:
                      </label>
                      {editSelectedTaxIds !== null && (
                        <div className="pl-6 space-y-1">
                          {editTaxes.map((tax) => (
                            <label key={tax._id} className="flex items-center gap-2 text-sm cursor-pointer">
                              <input
                                type="checkbox"
                                checked={editSelectedTaxIds.includes(tax._id)}
                                onChange={(e) => {
                                  setEditSelectedTaxIds(e.target.checked
                                    ? [...editSelectedTaxIds, tax._id]
                                    : editSelectedTaxIds.filter(id => id !== tax._id))
                                }}
                                className="accent-emerald-600 w-4 h-4"
                              />
                              {tax.name} ({tax.percentage}%)
                            </label>
                          ))}
                          {editSelectedTaxIds.length === 0 && (
                            <p className="text-xs text-slate-500 dark:text-slate-400">Tidak ada pajak yang dikenakan untuk menu ini.</p>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
              <div>
                <label htmlFor="edit-order-type" className="text-sm font-semibold mb-1 block">Tipe Penyajian</label>
                <select id="edit-order-type" value={editOrderScope} onChange={e => setEditOrderScope(e.target.value as "both" | "dine-in" | "take-away")} className="w-full px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent focus:ring-emerald-500">
                  <option value="both">Dine In &amp; Take Away</option>
                  <option value="dine-in">Hanya Dine In (makan di tempat)</option>
                  <option value="take-away">Hanya Take Away (dibawa pulang)</option>
                </select>
              </div>
              <div>
                <label htmlFor="edit-station" className="text-sm font-semibold mb-1 block">Diproses Oleh</label>
                <select id="edit-station" value={editStation} onChange={e => setEditStation(e.target.value as "kitchen" | "bar")} className="w-full px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent focus:ring-emerald-500">
                  <option value="kitchen">Kitchen (Makanan)</option>
                  <option value="bar">Bar (Minuman)</option>
                </select>
              </div>
              <div className="pt-4">
                <button type="submit" disabled={editingSubmitting} className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold transition disabled:opacity-50">
                  {editingSubmitting ? "Menyimpan..." : "Simpan Perubahan"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  )
}
