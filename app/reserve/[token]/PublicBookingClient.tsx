"use client"

import { useMemo, useState } from "react"
import { CalendarDays, CheckCircle2, Loader2, Users } from "lucide-react"
import { submitPublicReservationAction } from "@/app/actions/public-reservation"

type BookingData = {
  branchName: string
  address: string
  open: boolean
  openTime: string
  closeTime: string
  maxPartySize: number
  durationMinutes: number
  tables: { id: string; name: string; capacity: number; status: string }[]
}

type DoneData = {
  customerName: string
  partySize: number
  reservedAt: string
  tableName: string
  durationMinutes: number
  branchName: string
}

function todayISO(): string {
  const now = new Date()
  const pad = (n: number) => String(n).padStart(2, "0")
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

export default function PublicBookingClient({ token, data }: { token: string; data: BookingData }) {
  const [form, setForm] = useState({
    customerName: "",
    phone: "",
    partySize: 2,
    date: todayISO(),
    time: "19:00",
    tableId: "",
    notes: "",
  })
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState("")
  const [done, setDone] = useState<DoneData | null>(null)

  const minDate = todayISO()
  const maxDate = useMemo(() => {
    const d = new Date()
    d.setDate(d.getDate() + 30)
    const pad = (n: number) => String(n).padStart(2, "0")
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
  }, [])

  const set = (key: keyof typeof form, value: string | number) =>
    setForm((prev) => ({ ...prev, [key]: value }) as typeof prev)

  async function submit() {
    setError("")
    setSubmitting(true)
    try {
      const res = await submitPublicReservationAction(token, {
        ...form,
        partySize: Number(form.partySize),
      })
      if (!res.success) {
        setError(res.message || "Reservasi gagal dikirim. Coba lagi.")
        return
      }
      setDone(res.data as DoneData)
    } finally {
      setSubmitting(false)
    }
  }

  if (done) {
    const start = new Date(done.reservedAt)
    const end = new Date(start.getTime() + done.durationMinutes * 60_000)
    const jam = start.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })
    const selesai = end.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })
    const tanggal = start.toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long" })

    return (
      <main className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-3xl bg-white p-8 text-center shadow-lg">
          <CheckCircle2 className="mx-auto mb-4 h-16 w-16 text-emerald-500" />
          <h1 className="text-xl font-extrabold text-slate-900">Reservasi diterima</h1>
          <p className="mt-2 text-sm text-slate-500">
            Terima kasih, {done.customerName}. Meja disiapkan untuk {done.partySize} orang
            {done.tableName ? ` di ${done.tableName}` : ""}.
          </p>
          <p className="mt-4 text-lg font-extrabold text-teal-600">
            {tanggal} · {jam}–{selesai}
          </p>
          <p className="mt-2 text-sm text-slate-600">
            Status reservasi masih menunggu konfirmasi staf. Nomor HP Anda akan dihubungi bila ada perubahan.
          </p>
        </div>
      </main>
    )
  }

  return (
    <main className="min-h-screen bg-slate-50 pb-16">
      <header className="bg-white border-b border-slate-200 px-4 py-5">
        <p className="text-sm font-bold uppercase tracking-wider text-teal-800">Reservasi meja</p>
        <h1 className="text-lg font-extrabold text-slate-900">{data.branchName}</h1>
        {data.address ? <p className="text-sm text-slate-600">{data.address}</p> : null}
        <p className="mt-1 text-sm font-semibold text-slate-600">
          Layanan {data.openTime}–{data.closeTime} · durasi meja {data.durationMinutes} menit
        </p>
        {!data.open && (
          <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-700">
            Reservasi online sedang ditutup. Silakan hubungi kasir.
          </p>
        )}
      </header>

      <section className="mx-auto max-w-md px-4 py-6 space-y-4 bg-white">
        <label className="block">
          <span className="text-sm font-bold text-slate-800">Nama pemesan *</span>
          <input
            className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
            value={form.customerName}
            onChange={(e) => set("customerName", e.target.value)}
            placeholder="Nama Anda"
          />
        </label>

        <label className="block">
          <span className="text-sm font-bold text-slate-800">Nomor HP *</span>
          <input
            className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
            value={form.phone}
            onChange={(e) => set("phone", e.target.value)}
            inputMode="tel"
            placeholder="08xx xxxx xxxx"
          />
        </label>

        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="flex items-center gap-1 text-sm font-bold text-slate-700">
              <Users className="h-3.5 w-3.5" /> Jumlah tamu
            </span>
            <select
              className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm"
              value={form.partySize}
              onChange={(e) => set("partySize", e.target.value)}
            >
              {Array.from({ length: data.maxPartySize }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>
                  {n} orang
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="text-sm font-bold text-slate-800">Meja (opsional)</span>
            <select
              className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm"
              value={form.tableId}
              onChange={(e) => set("tableId", e.target.value)}
            >
              <option value="">Bebas / dari staf</option>
              {data.tables.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                  {t.capacity ? ` · ${t.capacity} kursi` : ""}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="flex items-center gap-1 text-sm font-bold text-slate-700">
              <CalendarDays className="h-3.5 w-3.5" /> Tanggal
            </span>
            <input
              type="date"
              min={minDate}
              max={maxDate}
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
              value={form.date}
              onChange={(e) => set("date", e.target.value)}
            />
          </label>

          <label className="block">
            <span className="text-sm font-bold text-slate-800">Jam datang</span>
            <input
              type="time"
              step={900}
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
              value={form.time}
              onChange={(e) => set("time", e.target.value)}
            />
          </label>
        </div>

        <label className="block">
          <span className="text-sm font-bold text-slate-800">Catatan</span>
          <textarea
            className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
            rows={2}
            maxLength={300}
            value={form.notes}
            onChange={(e) => set("notes", e.target.value)}
            placeholder="Contoh: kursi bayi, ulang tahun"
          />
        </label>

        {error ? (
          <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-600">{error}</p>
        ) : null}

        <button
          onClick={submit}
          disabled={submitting}
          className="w-full rounded-2xl bg-teal-600 py-3.5 text-sm font-extrabold text-white shadow-lg shadow-teal-600/20 transition-colors disabled:opacity-60"
        >
          {submitting ? <Loader2 className="mx-auto h-5 w-5 animate-spin" /> : "Kirim permintaan reservasi"}
        </button>

        <p className="text-center text-xs font-semibold text-slate-600">
          Permintaan Anda akan dikonfirmasi staf. Meja dianggap terpakai 90 menit sejak jam datang.
        </p>
      </section>
    </main>
  )
}
