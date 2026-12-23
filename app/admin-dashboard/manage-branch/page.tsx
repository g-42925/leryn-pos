"use client"

import { useState, useEffect } from "react"
import Link from "next/link"
import { GitBranch, Plus, ArrowRight, Loader2, RefreshCw, Store, Pencil, X } from "lucide-react"
import useGlobalState from "@/store/global"
import { getBranchesAction, addBranchAction, updateBranchAction } from "@/app/actions/manage-branch"

export default function ManageBranchPage() {
  const { accountId, hasHydrated } = useGlobalState()

  const [branches, setBranches] = useState<any[]>([])
  const [loading, setLoading] = useState(true)

  // Form State
  const [name, setName] = useState("")
  const [address, setAddress] = useState("")

  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState("")

  const [editing, setEditing] = useState<any | null>(null)
  const [editName, setEditName] = useState("")
  const [editAddress, setEditAddress] = useState("")
  const [editError, setEditError] = useState("")
  const [editSubmitting, setEditSubmitting] = useState(false)

  const openEdit = (b: any) => {
    setEditing(b)
    setEditName(b.name || "")
    setEditAddress(b.address || "")
    setEditError("")
  }

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editing) return
    if (!editName.trim()) {
      setEditError("Nama cabang wajib diisi!")
      return
    }
    setEditSubmitting(true)
    setEditError("")
    const result = await updateBranchAction(accountId, editing._id, editName, editAddress)
    if (result.success) {
      setEditing(null)
      loadData()
    } else {
      setEditError(result.message)
    }
    setEditSubmitting(false)
  }

  const loadData = async () => {
    if (!accountId) return
    setLoading(true)
    try {
      const branchesResult = await getBranchesAction(accountId)

      if (branchesResult.success) {
        setBranches(branchesResult.data || [])
      }
      else {
        console.error(branchesResult.message)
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
    } else if (hasHydrated && !accountId) {
      setLoading(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accountId, hasHydrated])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) {
      setError("Nama cabang wajib diisi!")
      return
    }
    setSubmitting(true)
    setError("")

    const result = await addBranchAction(accountId, name, address)
    if (result.success) {
      setName("")
      setAddress("")
      loadData()
    } else {
      setError(result.message)
    }
    setSubmitting(false)
  }

  if (!hasHydrated || loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-slate-50 dark:bg-slate-950">
        <Loader2 className="animate-spin w-10 h-10 text-sky-600" />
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
        <header className="flex items-center justify-between bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <Link href="/admin-dashboard" className="text-sm font-medium text-slate-700 dark:text-slate-300 hover:text-sky-700 dark:hover:text-sky-400 transition-colors">
                &larr; Back to Dashboard
              </Link>
            </div>
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight">Manage Branch</h1>
            <p className="text-slate-600 dark:text-slate-400 mt-2">Kelola daftar cabang dan outlet usaha Anda.</p>
          </div>
          <div className="h-14 w-14 bg-gradient-to-tr from-sky-500 to-cyan-500 rounded-2xl flex items-center justify-center text-white shadow-lg shrink-0 transform rotate-3">
            <GitBranch size={28} />
          </div>
        </header>

        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm">
          <h2 className="text-xl font-bold mb-6">Tambah Cabang Baru</h2>
          {error && <div className="mb-4 p-4 bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 rounded-xl text-sm font-medium border border-red-200 dark:border-red-800">{error}</div>}
          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="space-y-2">
              <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">Nama Cabang / Outlet</label>
              <input
                type="text"
                placeholder="Contoh: Cabang Jakarta Pusat"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent focus:ring-2 focus:ring-sky-500 outline-none transition-all"
                required
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">Alamat Cabang (Opsional)</label>
              <textarea
                placeholder="Detail alamat cabang..."
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent focus:ring-2 focus:ring-sky-500 outline-none transition-all resize-none min-h-[100px]"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={submitting}
                className="px-8 py-3 bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white rounded-xl font-semibold transition-all flex items-center justify-center gap-2 shadow-md hover:shadow-lg"
              >
                {submitting ? <Loader2 className="animate-spin w-5 h-5" /> : <Plus className="w-5 h-5" />}
                <span>Buat Cabang</span>
              </button>
            </div>
          </form>
        </section>

        <section className="space-y-4">
          <div className="flex items-center justify-between bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl px-6 py-4 shadow-sm">
            <h2 className="text-xl font-bold">Daftar Cabang Aktif</h2>
            <button onClick={loadData} className="text-sky-700 dark:text-sky-400 hover:text-sky-800 dark:hover:text-sky-300 flex items-center gap-1 text-sm font-medium transition-colors">
              <RefreshCw size={16} /> <span>Refresh</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {branches.length === 0 ? (
              <div className="col-span-full py-16 text-center text-slate-600 dark:text-slate-400 bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 rounded-2xl">
                Belum ada cabang yang terdaftar.
              </div>
            ) : (
              branches.map((branch) => (
                <div
                  key={branch._id}
                  className="group block bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm hover:shadow-xl transition-all hover:border-sky-500 relative overflow-hidden"
                >
                  <div className="absolute top-0 right-0 w-24 h-24 bg-gradient-to-bl from-sky-500 to-transparent opacity-10 group-hover:opacity-20 rounded-bl-full transition-opacity pointer-events-none" />

                  <div className="flex justify-between items-start mb-4">
                    <div className="h-12 w-12 bg-sky-100 dark:bg-sky-900/50 text-sky-600 dark:text-sky-400 rounded-xl flex items-center justify-center">
                      <Store size={24} />
                    </div>
                    <button
                      type="button"
                      onClick={() => openEdit(branch)}
                      className="relative z-10 p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                      aria-label={`Edit ${branch.name}`}
                    >
                      <Pencil size={16} />
                    </button>
                  </div>

                  <h3 className="text-xl font-bold mb-1 text-slate-900 dark:text-white">{branch.name}</h3>
                  <p className="text-sm text-slate-600 dark:text-slate-400 line-clamp-2 min-h-[40px] mb-4">
                    {branch.address || "Tidak ada alamat lengkap"}
                  </p>


                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-xl space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold flex items-center gap-2"><Pencil size={20} /> Edit Cabang</h2>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                aria-label="Tutup"
              >
                <X size={20} />
              </button>
            </div>
            {editError && (
              <div className="p-4 bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 rounded-xl text-sm font-medium border border-red-200 dark:border-red-800">
                {editError}
              </div>
            )}
            <form onSubmit={handleEditSubmit} className="space-y-5">
              <div className="space-y-2">
                <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">Nama Cabang / Outlet</label>
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent focus:ring-2 focus:ring-sky-500 outline-none transition-all"
                  required
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">Alamat Cabang (Opsional)</label>
                <textarea
                  value={editAddress}
                  onChange={(e) => setEditAddress(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent focus:ring-2 focus:ring-sky-500 outline-none transition-all resize-none min-h-[100px]"
                />
              </div>
              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="px-5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 font-medium hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={editSubmitting}
                  className="px-5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white font-semibold transition-colors flex items-center gap-2"
                >
                  {editSubmitting && <Loader2 className="w-4 h-4 animate-spin" />} Simpan Perubahan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  )
}
