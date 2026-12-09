import { NextRequest, NextResponse } from "next/server"
import { getStaffSession } from "@/lib/auth"

// In-memory store: bertahan selama server Next.js hidup.
// Semua entri di-scope per akun agar pesanan tidak bocor antar-akun.
export type RelayClient = {
  ctrl: ReadableStreamDefaultController
  accountId: string
  branchId?: string
}

declare global {
  var relayControllers: Set<ReadableStreamDefaultController>
  var relayClients: Set<RelayClient>
  var relayOrders: Map<string, any> // `${accountId}:${clientOrderId}` → order payload
}

if (!global.relayControllers) global.relayControllers = new Set()
if (!global.relayClients) global.relayClients = new Set()
if (!global.relayOrders) global.relayOrders = new Map()

export async function POST(req: NextRequest) {
  try {
    const session = await getStaffSession()
    if (!session) {
      return NextResponse.json({ success: false, message: "Tidak terautentikasi" }, { status: 401 })
    }

    const { clientOrderId, order } = await req.json()

    if (!clientOrderId || !order) {
      return NextResponse.json({ success: false, message: "clientOrderId dan order wajib diisi." }, { status: 400 })
    }

    const key = `${session.accountId}:${clientOrderId}`

    // ── Deduplication: jika clientOrderId ini sudah pernah dipush, abaikan ──
    if (global.relayOrders.has(key)) {
      return NextResponse.json({ success: true, duplicate: true, message: "Pesanan ini sudah pernah dikirim sebelumnya." })
    }

    const payload = {
      ...order,
      accountId: session.accountId,
      branchId: order.branchId || session.branchId,
      clientOrderId,
      relayedAt: new Date().toISOString(),
    }

    global.relayOrders.set(key, payload)

    // Broadcast ke cashier/kitchen akun yang sama via SSE
    const eventPayload = JSON.stringify({ type: "new_order", order: payload })
    const deadClients: RelayClient[] = []
    for (const client of global.relayClients) {
      if (client.accountId !== session.accountId) continue
      try {
        client.ctrl.enqueue(new TextEncoder().encode(`data: ${eventPayload}\n\n`))
      } catch {
        deadClients.push(client)
      }
    }
    deadClients.forEach(c => {
      global.relayClients.delete(c)
      global.relayControllers.delete(c.ctrl)
    })

    return NextResponse.json({ success: true, broadcasted: global.relayClients.size })
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 500 })
  }
}

// Hapus order dari relay store (dipanggil setelah kasir konfirmasi sync ke DB)
export async function DELETE(req: NextRequest) {
  try {
    const session = await getStaffSession()
    if (!session) {
      return NextResponse.json({ success: false, message: "Tidak terautentikasi" }, { status: 401 })
    }
    const { clientOrderId } = await req.json()
    if (clientOrderId) {
      global.relayOrders.delete(`${session.accountId}:${clientOrderId}`)
    }
    return NextResponse.json({ success: true })
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 500 })
  }
}
