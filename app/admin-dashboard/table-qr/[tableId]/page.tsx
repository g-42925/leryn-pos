"use client"

import { useEffect, useState } from "react"
import { useParams } from "next/navigation"
import Link from "next/link"
import { Loader2, Printer, RefreshCw, ArrowLeft } from "lucide-react"
import { ensureQrTokenAction, resetQrTokenAction } from "@/app/actions/manage-table"
import { qrSvg } from "@/lib/qr"

export default function TableQrPage() {
  const params = useParams<{ tableId: string }>()
  const [data, setData] = useState<{ name: string; qrToken: string } | null>(null)
  const [error, setError] = useState("")
  const [origin, setOrigin] = useState("")

  useEffect(() => {
    setOrigin(window.location.origin)
    ensureQrTokenAction(params.tableId)
      .then((res: any) => {
        if (!res.success) setError(res.message)
        else setData(res.data)
      })
      .catch((err: Error) => setError(err.message))
  }, [params.tableId])

  const resetToken = async () => {
    const res: any = await resetQrTokenAction(params.tableId)
    if (res.success) setData(res.data)
    else setError(res.message)
  }

  const url = data && origin ? `${origin}/order/${data.qrToken}` : ""

  return (
    <main className="min-h-screen bg-slate-100 p-6 print:bg-white print:p-0">
      <div className="mx-auto max-w-md">
        <div className="mb-4 flex items-center justify-between print:hidden">
          <Link href="/admin-dashboard/manage-table" className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-3 py-2 text-sm font-bold text-white">
            <ArrowLeft size={16} /> Kembali
          </Link>
          <div className="flex gap-2">
            <button
              onClick={resetToken}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-800"
            >
              <RefreshCw size={14} /> Reset QR
            </button>
            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-3 py-2 text-xs font-bold text-white"
            >
              <Printer size={14} /> Cetak
            </button>
          </div>
        </div>

        <div className="rounded-3xl bg-white p-8 text-center shadow-lg print:shadow-none">
          {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm font-semibold text-red-600">{error}</p>}
          {!data && !error && (
            <div className="flex items-center justify-center py-16 text-slate-400">
              <Loader2 className="animate-spin" />
            </div>
          )}
          {data && (
            <>
              <p className="text-xs font-bold uppercase tracking-widest text-teal-700">Scan untuk memesan</p>
              <h1 className="mt-1 text-2xl font-extrabold text-slate-900">Meja {data.name}</h1>
              <div
                className="mx-auto mt-4 w-64 max-w-full [&>svg]:h-auto [&>svg]:w-full"
                dangerouslySetInnerHTML={{ __html: qrSvg(url, 8, 4) }}
              />
              <p className="mt-4 break-all text-[11px] text-slate-600">{url}</p>
              <p className="mt-3 text-xs text-slate-500">
                Buka kamera ponsel, pindai QR, lalu pilih menu. Pesanan langsung masuk ke dapur.
              </p>
            </>
          )}
        </div>
      </div>
    </main>
  )
}
