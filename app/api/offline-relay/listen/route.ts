// SSE endpoint untuk cashier & kitchen agar menerima pesanan yang di-relay waitress.
// Sumber data: MongoDB (OfflineRelay), sehingga tidak hilang saat restart dan
// tetap bekerja lintas instance.
import { NextResponse } from "next/server"
import { connectToDatabase } from "@/lib/mongodb"
import OfflineRelay from "@/model/offline-relay"
import { getStaffSession } from "@/lib/auth"

export const dynamic = "force-dynamic"

type RelayClient = {
  ctrl: ReadableStreamDefaultController
  accountId: string
  branchId?: string
}

declare global {
  var relayControllers: Set<ReadableStreamDefaultController>
  var relayClients: Set<RelayClient>
}

if (!global.relayControllers) global.relayControllers = new Set()
if (!global.relayClients) global.relayClients = new Set()

const POLL_MS = 2000
const INITIAL_WINDOW_MS = 30 * 60 * 1000

export async function GET() {
  const session = await getStaffSession()
  if (!session) {
    return NextResponse.json({ message: "Tidak terautentikasi" }, { status: 401 })
  }

  await connectToDatabase()

  let controller: ReadableStreamDefaultController
  let pollTimer: ReturnType<typeof setInterval> | null = null

  const stream = new ReadableStream({
    start(ctrl) {
      controller = ctrl
      const client: RelayClient = {
        ctrl,
        accountId: session.accountId,
        branchId: session.branchId,
      }
      global.relayControllers.add(ctrl)
      global.relayClients.add(client)

      let lastSeen = new Date(Date.now() - INITIAL_WINDOW_MS)

      const pushRecent = async () => {
        const query: Record<string, unknown> = {
          accountId: session.accountId,
          createdAt: { $gt: lastSeen },
        }
        if (session.branchId) query.branchId = String(session.branchId)

        const rows = await OfflineRelay.find(query).sort({ createdAt: 1 }).limit(50).lean<any[]>()
        for (const row of rows) {
          const event = JSON.stringify({ type: "new_order", order: row.payload })
          try {
            ctrl.enqueue(new TextEncoder().encode(`data: ${event}\n\n`))
          } catch {
            return false
          }
          if (row.createdAt > lastSeen) lastSeen = row.createdAt
        }
        return true
      }

      pushRecent().catch((err) => console.error("[Relay SSE] initial load:", err?.message))

      pollTimer = setInterval(() => {
        pushRecent()
          .then((ok) => {
            if (ok === false) throw new Error("stream closed")
            try {
              ctrl.enqueue(new TextEncoder().encode(`: heartbeat\n\n`))
            } catch {
              throw new Error("stream closed")
            }
          })
          .catch(() => {
            if (pollTimer) clearInterval(pollTimer)
            global.relayClients.delete(client)
            global.relayControllers.delete(ctrl)
          })
      }, POLL_MS)
    },
    cancel() {
      if (pollTimer) clearInterval(pollTimer)
      for (const client of global.relayClients) {
        if (client.ctrl === controller) global.relayClients.delete(client)
      }
      global.relayControllers.delete(controller)
    },
  })

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  })
}
