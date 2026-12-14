import { getPublicBookingAction } from "@/app/actions/public-reservation"
import PublicBookingClient from "./PublicBookingClient"

export const dynamic = "force-dynamic"

export default async function PublicReservePage({
  params,
}: {
  params: Promise<{ token: string }>
}) {
  const { token } = await params
  const result = await getPublicBookingAction(token)

  if (!result.success || !result.data) {
    return (
      <main className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-3xl bg-white p-8 text-center shadow-lg">
          <div className="text-5xl mb-4">📅</div>
          <h1 className="text-xl font-extrabold text-slate-900 mb-2">Link tidak dikenali</h1>
          <p className="text-sm text-slate-500">
            {!result.success ? result.message : "Data cabang tidak tersedia."} Silakan hubungi restoran untuk reservasi.
          </p>
        </div>
      </main>
    )
  }

  return <PublicBookingClient token={token} data={result.data} />
}
