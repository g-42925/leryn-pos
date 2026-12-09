// SSE endpoint untuk cashier & kitchen agar menerima pesanan yang di-relay oleh waitress
import { NextResponse } from "next/server"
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
  var relayOrders: Map<string, any>
}

if (!global.relayControllers) global.relayControllers = new Set()
if (!global.relayClients) global.relayClients = new Set()
if (!global.relayOrders) global.relayOrders = new Map()

export async function GET() {
  // Hanya staff yang login boleh mendengarkan relay pesanan.
  const session = await getStaffSession()
  if (!session) {
    return NextResponse.json({ message: "Tidak terautentikasi" }, { status: 401 })
  }

  let controller: ReadableStreamDefaultController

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

      // Kirim semua pesanan akun ini yang sudah ada di relay store (device baru join)
      for (const [key, order] of global.relayOrders) {
        if (!key.startsWith(`${session.accountId}:`)) continue
        if (session.branchId && order.branchId && order.branchId !== session.branchId) continue
        const event = JSON.stringify({ type: "new_order", order })
        try {
          ctrl.enqueue(new TextEncoder().encode(`data: ${event}\n\n`))
        } catch {}
      }

      // Heartbeat agar koneksi SSE tidak timeout
      const heartbeat = setInterval(() => {
        try {
          ctrl.enqueue(new TextEncoder().encode(`: heartbeat\n\n`))
        } catch {
          clearInterval(heartbeat)
          global.relayClients.delete(client)
          global.relayControllers.delete(ctrl)
        }
      }, 15000)
    },
    cancel() {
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
      "Connection": "keep-alive",
      "X-Accel-Buffering": "no",
    },
  })
}
