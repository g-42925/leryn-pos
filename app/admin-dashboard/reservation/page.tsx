"use client"

import { useCallback, useEffect, useState } from "react"
import { CalendarDays, Loader2, Plus, Users, Phone, Check, X, Armchair, Clock, Link2, Copy, Hourglass } from "lucide-react"
import useGlobalState from "@/store/global"
import { getBranchesAction } from "@/app/actions/manage-branch"
import { getBranchTablesAction } from "@/app/actions/manage-table"
import {
  listReservationsAction,
  createReservationAction,
  updateReservationStatusAction,
  ensureReserveTokenAction,
  setReservationOpenAction,
  listWaitlistAction,
  addWaitlistEntryAction,
  seatWaitlistAction,
} from "@/app/actions/reservations-loyalty"

const STATUS_STYLE: Record<string, string> = {
  waiting: "bg-violet-50 text-violet-700",
  pending: "bg-amber-50 text-amber-700",
  confirmed: "bg-sky-50 text-sky-700",
  seated: "bg-teal-50 text-teal-700",
  completed: "bg-slate-100 text-slate-600",
  cancelled: "bg-red-50 text-red-600",
}

const STATUS_LABEL: Record<string, string> = {
  waiting: "Waitlist",
  pending: "Menunggu",
  confirmed: "Dikonfirmasi",
  seated: "Duduk",
  completed: "Selesai",
  cancelled: "Batal",
}

export default function ReservationPage() {
  const { accountId, role, branch: userBranch, hasHydrated } = useGlobalState()
  const isSuperadmin = role === "superadmin"

  const [branches, setBranches] = useState<any[]>([])
  const [branchId, setBranchId] = useState("")
  const [tables, setTables] = useState<any[]>([])
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [rows, setRows] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [saving, setSaving] = useState(false)

  const [form, setForm] = useState({
    customerName: "",
    phone: "",
    partySize: 2,
    reservedAt: "",
    tableId: "",
    notes: "",
  })

  const [reserveToken, setReserveToken] = useState("")
  const [reservationOpen, setReservationOpen] = useState(true)
  const [waitlist, setWaitlist] = useState<any[]>([])
  const [availableTables, setAvailableTables] = useState(0)
  const [waitForm, setWaitForm] = useState({ customerName: "", phone: "", partySize: 2 })
  const [seatPicks, setSeatPicks] = useState<Record<string, string>>({})
  const [copied, setCopied] = useState(false)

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
    const res: any = await listReservationsAction(accountId, branchId, date)
    if (res.success) setRows(res.data)
    else setError(res.message)
    setLoading(false)
  }, [accountId, branchId, date])

  useEffect(() => {
    load()
    if (accountId && branchId) {
      getBranchTablesAction(accountId, branchId).then((res: any) => {
        if (res.success) setTables(res.data || [])
      })
    }
  }, [load, accountId, branchId])

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError("")
    if (!form.reservedAt) {
      setError("Isi tanggal & jam reservasi.")
      return
    }
    setSaving(true)
    const res: any = await createReservationAction(accountId, branchId, form)
    setSaving(false)
    if (!res.success) {
      setError(res.message)
      return
    }
    setForm({ customerName: "", phone: "", partySize: 2, reservedAt: "", tableId: "", notes: "" })
    load()
  }

  const loadWaitlist = useCallback(async () => {
    if (!accountId || !branchId) return
    const res: any = await listWaitlistAction(accountId, branchId)
    if (res.success) {
      setWaitlist(res.data.rows || [])
      setAvailableTables(res.data.availableTables || 0)
    }
  }, [accountId, branchId])

  useEffect(() => {
    if (!accountId || !branchId) return
    ensureReserveTokenAction(accountId, branchId).then((res: any) => {
      if (res.success) {
        setReserveToken(res.data.token)
        setReservationOpen(res.data.reservationOpen !== false)
      }
    })
    loadWaitlist()
  }, [accountId, branchId, loadWaitlist])

  const publicUrl = reserveToken && typeof window !== "undefined" ? `${window.location.origin}/reserve/${reserveToken}` : ""

  const copyLink = async () => {
    if (!publicUrl) return
    await navigator.clipboard.writeText(publicUrl)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  const toggleChannel = async () => {
    const next = !reservationOpen
    const res: any = await setReservationOpenAction(accountId, branchId, next)
    if (res.success) setReservationOpen(next)
    else setError(res.message)
  }

  const submitWaitlist = async (e: React.FormEvent) => {
    e.preventDefault()
    setError("")
    const res: any = await addWaitlistEntryAction(accountId, branchId, {
      customerName: waitForm.customerName,
      phone: waitForm.phone,
      partySize: Number(waitForm.partySize),
    })
    if (!res.success) {
      setError(res.message)
      return
    }
    setWaitForm({ customerName: "", phone: "", partySize: 2 })
    loadWaitlist()
  }

  const seatWaitlist = async (id: string) => {
    const tableId = seatPicks[id]
    if (!tableId) {
      setError("Pilih meja sebelum mendudukkan tamu waitlist.")
      return
    }
    const res: any = await seatWaitlistAction(accountId, branchId, id, tableId)
    if (!res.success) setError(res.message)
    loadWaitlist()
    load()
  }

  const cancelWaitlist = async (id: string) => {
    const res: any = await updateReservationStatusAction(accountId, branchId, id, "cancelled")
    if (!res.success) setError(res.message)
    loadWaitlist()
  }

  const setStatus = async (id: string, status: string) => {
    const res: any = await updateReservationStatusAction(accountId, branchId, id, status as any)
    if (!res.success) setError(res.message)
    load()
  }

  if (!hasHydrated) return null

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight flex items-center gap-2">
            <CalendarDays className="text-teal-600" /> Reservasi Meja
          </h1>
          <p className="text-sm text-slate-500 mt-1">Kelola booking pelanggan dan status kedatangan.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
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
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold"
          />
        </div>
      </div>

      {error && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-600">{error}</p>}

      <section className="rounded-2xl bg-white p-4 shadow-sm">
        <h2 className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
          <Link2 size={16} className="text-teal-600" /> Link booking publik
        </h2>
        <p className="mt-1 text-xs text-slate-500">
          Tempel link ini di bio sosial media atau Google Maps — pelanggan bisa memesan meja sendiri tanpa login.
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <input
            readOnly
            value={publicUrl || "Menyiapkan link…"}
            className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600"
          />
          <button
            onClick={copyLink}
            disabled={!publicUrl}
            className="inline-flex items-center gap-1 rounded-xl bg-teal-600 px-3 py-2 text-xs font-bold text-white disabled:opacity-50"
          >
            <Copy size={12} /> {copied ? "Tersalin" : "Salin"}
          </button>
          <button
            onClick={toggleChannel}
            className={`inline-flex items-center gap-1 rounded-xl border px-3 py-2 text-xs font-bold ${
              reservationOpen ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-slate-200 bg-slate-50 text-slate-600"
            }`}
          >
            {reservationOpen ? "Booking online: buka" : "Booking online: tutup"}
          </button>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-[380px_1fr]">
        <form onSubmit={submit} className="space-y-3 rounded-2xl bg-white p-5 shadow-sm h-fit">
          <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
            <Plus size={16} /> Reservasi Baru
          </h2>
          <input
            required
            value={form.customerName}
            onChange={(e) => setForm({ ...form, customerName: e.target.value })}
            placeholder="Nama pelanggan"
            className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
          />
          <input
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
            placeholder="No. HP"
            inputMode="tel"
            className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
          />
          <div className="flex gap-2">
            <input
              type="number"
              min={1}
              value={form.partySize}
              onChange={(e) => setForm({ ...form, partySize: Number(e.target.value) })}
              className="w-24 rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
            />
            <input
              type="datetime-local"
              required
              value={form.reservedAt}
              onChange={(e) => setForm({ ...form, reservedAt: e.target.value })}
              className="flex-1 rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
            />
          </div>
          <select
            value={form.tableId}
            onChange={(e) => setForm({ ...form, tableId: e.target.value })}
            className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
          >
            <option value="">Pilih meja (opsional)</option>
            {tables.map((t) => (
              <option key={t._id} value={t._id}>{t.name} · {t.capacity} pax</option>
            ))}
          </select>
          <textarea
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
            placeholder="Catatan (mis. ulang tahun, alergi)"
            rows={2}
            className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
          />
          <button
            type="submit"
            disabled={saving}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-600 py-2.5 text-sm font-bold text-white hover:bg-teal-700 disabled:opacity-50"
          >
            {saving ? <Loader2 size={16} className="animate-spin" /> : <Plus size={16} />} Simpan reservasi
          </button>
        </form>

        <div className="space-y-3">
          <section className="rounded-2xl bg-white p-4 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
                <Hourglass size={16} className="text-violet-600" /> Waitlist / Antrean
              </h2>
              <span className="text-[11px] font-semibold text-slate-500">
                {waitlist.length} menunggu · {availableTables} meja kosong
              </span>
            </div>

            <form onSubmit={submitWaitlist} className="mt-3 flex flex-wrap gap-2">
              <input
                required
                value={waitForm.customerName}
                onChange={(e) => setWaitForm({ ...waitForm, customerName: e.target.value })}
                placeholder="Nama tamu"
                className="min-w-0 flex-1 rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <input
                value={waitForm.phone}
                onChange={(e) => setWaitForm({ ...waitForm, phone: e.target.value })}
                placeholder="No. HP"
                inputMode="tel"
                className="w-32 rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <input
                type="number"
                min={1}
                value={waitForm.partySize}
                onChange={(e) => setWaitForm({ ...waitForm, partySize: Number(e.target.value) })}
                className="w-20 rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded-xl bg-violet-600 px-3 py-2 text-xs font-bold text-white"
              >
                <Plus size={12} /> Tambah antrean
              </button>
            </form>

            {waitlist.length === 0 ? (
              <p className="mt-3 text-xs text-slate-500">Belum ada tamu menunggu.</p>
            ) : (
              <ul className="mt-3 divide-y divide-slate-100">
                {waitlist.map((w) => (
                  <li key={w._id} className="flex flex-wrap items-center gap-2 py-2">
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-violet-50 text-[11px] font-extrabold text-violet-700">
                      {String(w.queueNumber || 0).padStart(2, "0")}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-slate-900">{w.customerName}</p>
                      <p className="text-[11px] text-slate-500">
                        {w.partySize} pax · est. {w.estimatedWaitMinutes || 0} menit
                        {w.phone ? ` · ${w.phone}` : ""}
                      </p>
                    </div>
                    <select
                      value={seatPicks[w._id] || ""}
                      onChange={(e) => setSeatPicks({ ...seatPicks, [w._id]: e.target.value })}
                      className="rounded-lg border border-slate-200 px-2 py-1.5 text-xs font-semibold"
                    >
                      <option value="">Pilih meja</option>
                      {tables
                        .filter((t) => t.status === "available")
                        .map((t) => (
                          <option key={t._id} value={t._id}>
                            {t.name} · {t.capacity} pax
                          </option>
                        ))}
                    </select>
                    <button
                      onClick={() => seatWaitlist(w._id)}
                      className="inline-flex items-center gap-1 rounded-lg bg-teal-600 px-2.5 py-1.5 text-xs font-bold text-white"
                    >
                      <Armchair size={12} /> Dudukkan
                    </button>
                    <button
                      onClick={() => cancelWaitlist(w._id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-bold text-red-600"
                    >
                      <X size={12} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {loading && (
            <div className="flex items-center gap-2 rounded-2xl bg-white p-6 text-sm text-slate-500 shadow-sm">
              <Loader2 size={16} className="animate-spin" /> Memuat reservasi…
            </div>
          )}
          {!loading && rows.length === 0 && (
            <div className="rounded-2xl bg-white p-6 text-sm text-slate-500 shadow-sm">
              Belum ada reservasi untuk tanggal ini.
            </div>
          )}
          {rows.map((r) => (
            <article key={r._id} className="rounded-2xl bg-white p-4 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="font-extrabold text-slate-900">{r.customerName}</h3>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1"><Clock size={12} /> {new Date(r.reservedAt).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" })}</span>
                    <span className="inline-flex items-center gap-1"><Users size={12} /> {r.partySize} pax</span>
                    {r.phone && <span className="inline-flex items-center gap-1"><Phone size={12} /> {r.phone}</span>}
                    {r.tableName && <span className="inline-flex items-center gap-1"><Armchair size={12} /> {r.tableName}</span>}
                    {r.source === "public" && (
                      <span className="rounded-full bg-teal-50 px-2 py-0.5 text-[10px] font-bold text-teal-700">Booking online</span>
                    )}
                  </p>
                  {r.notes && <p className="mt-2 text-xs text-slate-500 italic">“{r.notes}”</p>}
                </div>
                <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${STATUS_STYLE[r.status]}`}>
                  {STATUS_LABEL[r.status]}
                </span>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {r.status === "pending" && (
                  <button onClick={() => setStatus(r._id, "confirmed")} className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-bold text-white">
                    <Check size={12} /> Konfirmasi
                  </button>
                )}
                {(r.status === "pending" || r.status === "confirmed") && (
                  <>
                    <button onClick={() => setStatus(r._id, "seated")} className="inline-flex items-center gap-1 rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-bold text-white">
                      <Armchair size={12} /> Dudukkan
                    </button>
                    <button onClick={() => setStatus(r._id, "cancelled")} className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-3 py-1.5 text-xs font-bold text-red-600">
                      <X size={12} /> Batal
                    </button>
                  </>
                )}
                {r.status === "seated" && (
                  <button onClick={() => setStatus(r._id, "completed")} className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-bold text-white">
                    <Check size={12} /> Selesai
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      </div>
    </div>
  )
}
