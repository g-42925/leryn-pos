import { getSelfOrderMenuAction } from "@/app/actions/self-order"
import SelfOrderClient from "./SelfOrderClient"

export const dynamic = "force-dynamic"

export default async function SelfOrderPage({
  params,
}: {
  params: Promise<{ token: string }>
}) {
  const { token } = await params
  const result = await getSelfOrderMenuAction(token)

  if (!result.success) {
    return (
      <main className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-3xl bg-white p-8 text-center shadow-lg">
          <div className="text-5xl mb-4">🍽️</div>
          <h1 className="text-xl font-extrabold text-slate-900 mb-2">QR tidak dikenali</h1>
          <p className="text-sm text-slate-500">
            {result.message} Silakan minta bantuan pelayan untuk memesan.
          </p>
        </div>
      </main>
    )
  }

  return <SelfOrderClient token={token} data={result.data} />
}
