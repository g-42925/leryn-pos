"use client"

import { useState, useEffect } from "react"
import Link from "next/link"
import { Shield, Plus, Loader2, RefreshCw, KeyRound, Trash2, Edit, X } from "lucide-react"
import useGlobalState from "@/store/global"
import { getRolesAction, addRoleAction, deleteRoleAction, editRoleAction } from "@/app/actions/manage-role"
import { getPermissionsAction } from "@/app/actions/manage-permission"
import { STAFF_CAPABILITIES, DEFAULT_CAPABILITIES } from "@/lib/staff-capabilities"

const ACCESS_TYPES = [
  { id: "kasir", label: "Kasir (Pembayaran)" },
  { id: "dapur", label: "Dapur (KDS)" },
  { id: "waitress", label: "Waitress (Menerima Orderan)" },
  { id: "bar", label: "Bar (Minuman)" },
]

function CapabilityPicker({
  idPrefix,
  selected,
  onChange,
  onResetToDefault,
}: {
  idPrefix: string
  selected: string[]
  onChange: (next: string[]) => void
  onResetToDefault?: () => void
}) {
  const toggle = (id: string) => {
    onChange(selected.includes(id) ? selected.filter((c) => c !== id) : [...selected, id])
  }
  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-4 space-y-3 bg-slate-50/60 dark:bg-slate-800/40">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {STAFF_CAPABILITIES.map((cap) => (
          <label
            key={cap.id}
            htmlFor={`${idPrefix}-${cap.id}`}
            className="flex items-start gap-3 rounded-lg px-3 py-2 cursor-pointer hover:bg-white dark:hover:bg-slate-800 transition-colors"
          >
            <input
              id={`${idPrefix}-${cap.id}`}
              type="checkbox"
              checked={selected.includes(cap.id)}
              onChange={() => toggle(cap.id)}
              className="mt-0.5 h-5 w-5 rounded border-slate-300 text-amber-600 focus:ring-2 focus:ring-amber-500"
            />
            <span>
              <span className="block text-sm font-semibold text-slate-800 dark:text-slate-200">{cap.label}</span>
              <span className="block text-xs text-slate-500 dark:text-slate-400">{cap.description}</span>
            </span>
          </label>
        ))}
      </div>
      {onResetToDefault && (
        <button
          type="button"
          onClick={onResetToDefault}
          className="text-xs font-medium text-amber-600 hover:text-amber-700 underline underline-offset-2"
        >
          Kembalikan ke bawaan hak akses ini
        </button>
      )}
      {selected.length === 0 && (
        <p className="text-xs text-slate-500 dark:text-slate-400">Tanpa izin: role ini tidak bisa void, refund, diskon, atau kelola shift.</p>
      )}
    </div>
  )
}

export default function ManageRolePage() {
  const { accountId, hasHydrated } = useGlobalState()

  const [roles, setRoles] = useState<Record<string, unknown>[]>([])
  const [availablePermissions, setAvailablePermissions] = useState<any[]>([])
  const [loading, setLoading] = useState(true)

  // Form State
  const [name, setName] = useState("")
  const [selectedAccess, setSelectedAccess] = useState<string>("kasir")
  const [selectedCaps, setSelectedCaps] = useState<string[]>(DEFAULT_CAPABILITIES.kasir)

  const [submitting, setSubmitting] = useState(false)
  const [deleting, setDeleting] = useState<string | null>(null)
  const [error, setError] = useState("")
  const [successMsg, setSuccessMsg] = useState("")

  // Edit Modal State
  const [isEditModalOpen, setIsEditModalOpen] = useState(false)
  const [editingRole, setEditingRole] = useState<any>(null)
  const [editName, setEditName] = useState("")
  const [editAccess, setEditAccess] = useState<string>("kasir")
  const [editCaps, setEditCaps] = useState<string[]>([])
  const [editingSubmitting, setEditingSubmitting] = useState(false)

  const loadData = async () => {
    if (!accountId) return
    setLoading(true)
    try {
      const [roleRes, permRes] = await Promise.all([
        getRolesAction(accountId),
        getPermissionsAction(accountId)
      ])

      if (permRes.success) {
        setAvailablePermissions(permRes.data || [])
      } else {
        console.error(permRes.message)
      }

      if (roleRes.success) {
        setRoles(roleRes.data || [])
      }
      else {
        //console.error('')
      }
    }
    catch (e) {
      const err = e as Error
      console.error(err.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let active = true
    if (hasHydrated && accountId) {
      loadData().then(() => {
        if (!active) return
      })
    } else if (hasHydrated && !accountId) {
      setLoading(false)
    }
    return () => { active = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accountId, hasHydrated])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) {
      setError("Nama Role wajib diisi!")
      return
    }

    setSubmitting(true)
    setError("")
    setSuccessMsg("")

    const result = await addRoleAction(accountId, name, [selectedAccess], selectedCaps)
    if (result.success) {
      setName("")
      setSelectedAccess("kasir")
      setSelectedCaps(DEFAULT_CAPABILITIES.kasir)
      setSuccessMsg("Role berhasil ditambahkan!")
      setTimeout(() => setSuccessMsg(""), 3000)
      loadData()
    } else {
      setError(result.message)
    }
    setSubmitting(false)
  }

  const handleDelete = async (roleId: string) => {
    if (!confirm("Apakah Anda yakin ingin menghapus Role ini?")) return

    setDeleting(roleId)
    const result = await deleteRoleAction(roleId, accountId)
    if (result.success) {
      loadData()
    } else {
      alert(result.message)
    }
    setDeleting(null)
  }

  const handleOpenEdit = (role: any) => {
    setEditingRole(role)
    setEditName(role.name)
    setEditAccess(role.accessType || "kasir")
    setEditCaps(Array.isArray(role.capabilities) ? role.capabilities : (DEFAULT_CAPABILITIES[role.accessType || "kasir"] || []))
    setIsEditModalOpen(true)
  }

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editName.trim()) {
      return
    }
    setEditingSubmitting(true)
    const result = await editRoleAction(editingRole._id, accountId, editName, [editAccess], editCaps)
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
        <Loader2 className="animate-spin w-10 h-10 text-amber-600" />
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

  const groupedAvailablePermissions = availablePermissions.reduce((acc, perm) => {
    const gn = perm.groupName || 'Uncategorized';
    if (!acc[gn]) acc[gn] = [];
    acc[gn].push(perm);
    return acc;
  }, {} as Record<string, any>);

  return (
    <>
      <main className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-50 p-6 sm:p-10 font-sans">
        <div className="max-w-5xl mx-auto space-y-8">
          <header className="flex items-center justify-between">
            <div>
              <div className="flex items-center gap-2 mb-2">
                <Link href="/admin-dashboard" className="text-sm font-medium text-slate-500 hover:text-amber-600 transition-colors">
                  &larr; Back to Dashboard
                </Link>
              </div>
              <h1 className="text-4xl font-extrabold tracking-tight">Manage Role</h1>
              <p className="text-slate-500 dark:text-slate-400 mt-2">Kelola posisi dan hak akses sistem keamanan restoran Anda.</p>
            </div>
            <div className="h-14 w-14 bg-gradient-to-tr from-amber-500 to-yellow-500 rounded-2xl flex items-center justify-center text-white shadow-lg shrink-0 transform rotate-3">
              <Shield size={28} />
            </div>
          </header>

          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm">
            <h2 className="text-xl font-bold mb-6">Tambah Role Baru</h2>
            {error && <div className="mb-4 p-4 bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 rounded-xl text-sm font-medium border border-red-200 dark:border-red-800">{error}</div>}
            {successMsg && <div className="mb-4 p-4 bg-green-50 dark:bg-green-900/20 text-green-600 dark:text-green-400 rounded-xl text-sm font-medium border border-green-200 dark:border-green-800">{successMsg}</div>}

            <form onSubmit={handleSubmit} className="space-y-5">
              <div className="space-y-2 flex flex-row gap-3 items-center">
                <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">Nama Posisi / Role</label>
                <input
                  type="text"
                  placeholder="Contoh: Manajer Operasional"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full md:w-1/2 px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent focus:ring-2 focus:ring-amber-500 outline-none transition-all"
                  required
                />
              </div>

              <div className="space-y-2 flex flex-row gap-3 items-center pt-2">
                <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">Hak Akses</label>
                <select
                  value={selectedAccess}
                  onChange={(e) => {
                    setSelectedAccess(e.target.value)
                    setSelectedCaps(DEFAULT_CAPABILITIES[e.target.value] || [])
                  }}
                  className="w-full md:w-1/2 px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent focus:ring-2 focus:ring-amber-500 outline-none transition-all"
                >
                  {ACCESS_TYPES.map(type => (
                    <option key={type.id} value={type.id} className="text-slate-900">{type.label}</option>
                  ))}
                </select>
              </div>

              <div className="space-y-2 pt-2">
                <div className="flex items-baseline justify-between gap-3">
                  <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">Izin Tindakan</label>
                  <span className="text-xs text-slate-400">Bisa diubah kapan saja</span>
                </div>
                <CapabilityPicker
                  idPrefix="new-role"
                  selected={selectedCaps}
                  onChange={setSelectedCaps}
                  onResetToDefault={() => setSelectedCaps(DEFAULT_CAPABILITIES[selectedAccess] || [])}
                />
              </div>

              <div className="flex justify-end pt-4">
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-8 py-3 bg-gradient-to-r from-amber-500 to-yellow-600 hover:from-amber-600 hover:to-yellow-700 disabled:opacity-50 text-white rounded-xl font-semibold transition-all flex items-center justify-center gap-2 shadow-md hover:shadow-lg"
                >
                  {submitting ? <Loader2 className="animate-spin w-5 h-5" /> : <Plus className="w-5 h-5" />}
                  <span>Tambah Role</span>
                </button>
              </div>
            </form>
          </section>

          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold">Daftar Role Aktif</h2>
              <button onClick={loadData} className="text-amber-600 hover:text-amber-700 flex items-center gap-1 text-sm font-medium transition-colors">
                <RefreshCw size={16} /> <span>Refresh</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {roles.length === 0 ? (
                <div className="col-span-full py-16 text-center text-slate-500 dark:text-slate-400 border border-dashed border-slate-300 dark:border-slate-700 rounded-2xl">
                  Belum ada role yang terdaftar. Silakan tambahkan role baru.
                </div>
              ) : (
                roles.map((role: any) => (
                  <div
                    key={role._id}
                    className="group block bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm hover:shadow-xl transition-all hover:border-amber-500 relative overflow-hidden"
                  >
                    <div className="absolute top-0 right-0 w-24 h-24 bg-gradient-to-bl from-amber-500 to-yellow-500 opacity-10 group-hover:opacity-20 rounded-bl-full transition-opacity" />

                    <div className="flex justify-between items-start mb-4">
                      <div className="h-12 w-12 bg-amber-100 dark:bg-amber-900/50 text-amber-600 dark:text-amber-400 rounded-xl flex items-center justify-center shadow-inner">
                        <KeyRound size={24} />
                      </div>
                      <div className="flex gap-2">
                        <button
                          onClick={() => handleOpenEdit(role)}
                          className="text-slate-400 hover:text-amber-500 p-2 rounded-lg hover:bg-amber-50 dark:hover:bg-amber-950 transition-colors"
                          title="Edit Role"
                        >
                          <Edit size={18} />
                        </button>
                        <button
                          onClick={() => handleDelete(role._id)}
                          disabled={deleting === role._id}
                          className="text-slate-400 hover:text-red-500 p-2 rounded-lg hover:bg-red-50 dark:hover:bg-red-950 transition-colors"
                          title="Hapus Role"
                        >
                          {deleting === role._id ? <Loader2 className="animate-spin w-4 h-4" /> : <Trash2 size={18} />}
                        </button>
                      </div>
                    </div>

                    <h3 className="text-xl font-bold mb-1 text-slate-900 dark:text-white capitalize">{role.name}</h3>
                    <div className="text-sm text-slate-500 dark:text-slate-400 mb-4">
                      Tipe Akses: {ACCESS_TYPES.find(t => t.id === (role.accessType || ""))?.label || role.accessType || "kasir"}
                    </div>

                    <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap gap-2">
                      <div className="text-xs font-semibold px-2.5 py-1 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-md">
                        {role.accessType || "kasir"}
                      </div>
                      {(Array.isArray(role.capabilities)
                        ? role.capabilities
                        : (DEFAULT_CAPABILITIES[role.accessType || "kasir"] || [])
                      ).map((capId: string) => (
                        <div key={capId} className="text-xs font-medium px-2.5 py-1 bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 rounded-md border border-amber-100 dark:border-amber-900">
                          {STAFF_CAPABILITIES.find(c => c.id === capId)?.label || capId}
                        </div>
                      ))}
                      {(() => {
                        const caps = Array.isArray(role.capabilities)
                          ? role.capabilities
                          : (DEFAULT_CAPABILITIES[role.accessType || "kasir"] || [])
                        return caps.length === 0 ? (
                          <div className="text-xs font-medium px-2.5 py-1 bg-slate-50 dark:bg-slate-800/60 text-slate-500 rounded-md border border-dashed border-slate-300 dark:border-slate-700">
                            Tanpa izin tindakan
                          </div>
                        ) : null
                      })()}
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      </main>

      {isEditModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-xl w-full max-w-2xl overflow-hidden relative my-8">
            <button onClick={() => setIsEditModalOpen(false)} className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200">
              <X size={24} />
            </button>
            <div className="p-6 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-xl font-bold">Edit Role</h3>
            </div>
            <form onSubmit={handleEditSubmit} className="p-6 space-y-4">
              <div>
                <label className="text-sm font-semibold mb-1 block">Nama Posisi / Role</label>
                <input type="text" required value={editName} onChange={e => setEditName(e.target.value)} className="w-full px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent focus:ring-amber-500" />
              </div>

              <div className="pt-2">
                <label className="text-sm font-semibold mb-1 block">Hak Akses</label>
                <select
                  value={editAccess}
                  onChange={(e) => {
                    setEditAccess(e.target.value)
                    setEditCaps(DEFAULT_CAPABILITIES[e.target.value] || [])
                  }}
                  className="w-full px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent focus:ring-amber-500"
                >
                  {ACCESS_TYPES.map(type => (
                    <option key={type.id} value={type.id} className="text-slate-900">{type.label}</option>
                  ))}
                </select>
              </div>

              <div className="pt-2">
                <label className="text-sm font-semibold mb-1 block">Izin Tindakan</label>
                <CapabilityPicker
                  idPrefix="edit-role"
                  selected={editCaps}
                  onChange={setEditCaps}
                />
              </div>

              <div className="pt-4">
                <button type="submit" disabled={editingSubmitting} className="w-full py-3 bg-gradient-to-r from-amber-500 to-yellow-600 hover:from-amber-600 hover:to-yellow-700 text-white rounded-xl font-bold transition disabled:opacity-50">
                  {editingSubmitting ? "Menyimpan..." : "Simpan Perubahan"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  )
}

