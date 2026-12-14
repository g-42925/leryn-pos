"use client"

import { useCallback, useEffect, useState } from "react"
import { Award, Loader2, Plus, Minus, Gift } from "lucide-react"
import useGlobalState from "@/store/global"
import { getBranchesAction } from "@/app/actions/manage-branch"
import { listLoyaltyAction, adjustPointsAction } from "@/app/actions/reservations-loyalty"
import { tierForPoints, DEFAULT_RUPIAH_PER_POINT, DEFAULT_POINT_VALUE } from "@/lib/loyalty"

const TIER_STYLE: Record<string, string> = {
  Bronze: "bg-amber-100 text-amber-800",
  Silver: "bg-slate-200 text-slate-700",
  Gold: "bg-yellow-100 text-yellow-800",
  Platinum: "bg-violet-100 text-violet-800",
}

export default function LoyaltyPage() {
  const { accountId, role, branch: userBranch, hasHydrated } = useGlobalState()
  const isSuperadmin = role === "superadmin"

  const [branches, setBranches] = useState<any[]>([])
  const [branchId, setBranchId] = useState("")
  const [customers, setCustomers] = useState<any[]>([])
  const [transactions, setTransactions] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [adjust, setAdjust] = useState<{ customerId: string; points: number; note: string } | null>(null)

  useEffect(() => {
    if (!hasHydrated || !accountId) return
    getBranchesAction(accountId).then((res: any) => {
      if (!res.success) return
      setBranches(res.data || [])
      const initial = isSuperadmin ? res.data?.[0]?._id : userBranch
      if (initial) setBranchId(initial)
    })
  }, [accountId, hasHydrated, isSuperadmin, userBranch])

  const load = useCallback(async () => {
    if (!accountId || !branchId) return
    setLoading(true)
    setError("")
    const res: any = await listLoyaltyAction(accountId, branchId)
    if (res.success) {
      setCustomers(res.data.customers)
      setTransactions(res.data.transactions)
    } else {
      setError(res.message)
    }
    setLoading(false)
  }, [accountId, branchId])

  useEffect(() => {
    load()
  }, [load])

  const saveAdjust = async () => {
    if (!adjust) return
    const res: any = await adjustPointsAction(accountId, branchId, adjust.customerId, adjust.points, adjust.note)
    if (!res.success) setError(res.message)
    setAdjust(null)
    load()
  }

  if (!hasHydrated) return null

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight flex items-center gap-2">
            <Award className="text-teal-600" /> Loyalitas Pelanggan
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            {DEFAULT_RUPIAH_PER_POINT.toLocaleString("id-ID")} rupiah = 1 poin · 1 poin = Rp{DEFAULT_POINT_VALUE.toLocaleString("id-ID")} saat ditukar.
          </p>
        </div>
        {isSuperadmin && branches.length > 0 && (
          <select
            value={branchId}
            onChange={(e) => setBranchId(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold"
          >
            {branches.map((b) => (
              <option key={b._id} value={b._id}>{b.name}</option>
            ))}
          </select>
        )}
      </div>

      {error && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-600">{error}</p>}

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <section className="rounded-2xl bg-white shadow-sm overflow-hidden">
          <header className="border-b border-slate-100 px-5 py-4">
            <h2 className="text-sm font-extrabold text-slate-900">Pelanggan & Saldo Poin</h2>
          </header>
          {loading ? (
            <div className="flex items-center gap-2 p-6 text-sm text-slate-500">
              <Loader2 size={16} className="animate-spin" /> Memuat…
            </div>
          ) : customers.length === 0 ? (
            <p className="p-6 text-sm text-slate-500">Belum ada pelanggan dengan poin.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {customers.map((c) => (
                <li key={c._id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                  <div>
                    <p className="text-sm font-bold text-slate-900">{c.name}</p>
                    <p className="text-xs text-slate-500">{c.phone || c.email || "-"}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${TIER_STYLE[tierForPoints(c.loyaltyPoints || 0)]}`}>
                      {tierForPoints(c.loyaltyPoints || 0)}
                    </span>
                    <span className="text-sm font-extrabold text-teal-700">{c.loyaltyPoints || 0} poin</span>
                    <button
                      onClick={() => setAdjust({ customerId: c._id, points: 10, note: "" })}
                      className="rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-bold text-slate-600 hover:bg-slate-50"
                    >
                      Ubah
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-2xl bg-white shadow-sm">
          <header className="border-b border-slate-100 px-5 py-4">
            <h2 className="text-sm font-extrabold text-slate-900">Transaksi Poin Terbaru</h2>
          </header>
          <ul className="max-h-[520px] divide-y divide-slate-100 overflow-y-auto">
            {transactions.map((t) => (
              <li key={t._id} className="px-5 py-3">
                <div className="flex items-center justify-between">
                  <span className={`text-sm font-bold ${t.points >= 0 ? "text-emerald-600" : "text-red-500"}`}>
                    {t.points >= 0 ? "+" : ""}{t.points} poin
                  </span>
                  <span className="text-[11px] text-slate-400">
                    {new Date(t.createdAt).toLocaleString("id-ID", { dateStyle: "short", timeStyle: "short" })}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-slate-500">{t.note || t.type}</p>
              </li>
            ))}
            {transactions.length === 0 && !loading && (
              <li className="px-5 py-6 text-sm text-slate-500">Belum ada transaksi poin.</li>
            )}
          </ul>
        </section>
      </div>

      {adjust && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl">
            <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2"><Gift size={16} /> Ubah Poin</h3>
            <p className="mt-1 text-xs text-slate-500">Nilai positif menambah, negatif mengurangi.</p>
            <div className="mt-3 flex gap-2">
              <button onClick={() => setAdjust({ ...adjust, points: Math.max(1, adjust.points) })} className="rounded-lg border border-slate-200 p-2"><Plus size={14} /></button>
              <input
                type="number"
                value={adjust.points}
                onChange={(e) => setAdjust({ ...adjust, points: Number(e.target.value) })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-center"
              />
              <button onClick={() => setAdjust({ ...adjust, points: -Math.abs(adjust.points) })} className="rounded-lg border border-slate-200 p-2"><Minus size={14} /></button>
            </div>
            <input
              value={adjust.note}
              onChange={(e) => setAdjust({ ...adjust, note: e.target.value })}
              placeholder="Catatan (mis. kompensasi)"
              className="mt-2 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
            <div className="mt-3 flex gap-2">
              <button onClick={() => setAdjust(null)} className="flex-1 rounded-lg border border-slate-200 py-2 text-sm font-bold text-slate-600">Batal</button>
              <button onClick={saveAdjust} className="flex-1 rounded-lg bg-teal-600 py-2 text-sm font-bold text-white">Simpan</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
