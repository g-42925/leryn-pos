import { NextRequest, NextResponse } from "next/server"
import { connectToDatabase } from "@/lib/mongodb"
import OfflineRelay from "@/model/offline-relay"
import { getStaffSession } from "@/lib/auth"

// Klien SSE yang terhubung di proses ini (fast-path broadcast).
export type RelayClient = {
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

export async function POST(req: NextRequest) {
  try {
    const session = await getStaffSession()
    if (!session) {
      return NextResponse.json({ success: false, message: "Tidak terautentikasi" }, { status: 401 })
    }

    const { clientOrderId, order } = await req.json()
    if (!clientOrderId || !order) {
      return NextResponse.json(
        { success: false, message: "clientOrderId dan order wajib diisi." },
        { status: 400 }
      )
    }

    await connectToDatabase()
    const key = `${session.accountId}:${clientOrderId}`
    const payload = {
      ...order,
      accountId: session.accountId,
      branchId: order.branchId || session.branchId,
      clientOrderId,
      relayedAt: new Date().toISOString(),
    }

    try {
      await OfflineRelay.create({
        key,
        accountId: session.accountId,
        branchId: String(payload.branchId || ""),
        clientOrderId,
        payload,
      })
    } catch (err: any) {
      if (err?.code === 11000) {
        return NextResponse.json({
          success: true,
          duplicate: true,
          message: "Pesanan ini sudah pernah dikirim sebelumnya.",
        })
      }
      throw err
    }

    // Broadcast cepat ke klien SSE di proses ini; klien di instance lain
    // akan menerimanya lewat polling database.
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
    deadClients.forEach((c) => {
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
      await connectToDatabase()
      await OfflineRelay.deleteOne({ key: `${session.accountId}:${clientOrderId}` })
    }
    return NextResponse.json({ success: true })
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 500 })
  }
}
