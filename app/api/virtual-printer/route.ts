import { NextRequest, NextResponse } from "next/server"
import { getAdminSession } from "@/lib/auth"
import { getVirtualPrinterHub, type VirtualStation } from "@/lib/virtual-printer/simulator"

const STATIONS: VirtualStation[] = ["receipt", "kitchen", "bar"]

export async function GET(req: NextRequest) {
  const session = await getAdminSession()
  if (!session) return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 })

  const hub = getVirtualPrinterHub()
  const printerId = req.nextUrl.searchParams.get("printerId")
  return NextResponse.json({
    success: true,
    printers: hub.list(),
    jobs: printerId ? hub.jobs(printerId) : undefined,
  })
}

export async function POST(req: NextRequest) {
  const session = await getAdminSession()
  if (!session) return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 })

  try {
    const body = await req.json()
    const hub = getVirtualPrinterHub()
    const action = body?.action as string

    switch (action) {
      case "create": {
        const station = STATIONS.includes(body.station) ? (body.station as VirtualStation) : "receipt"
        const printer = await hub.create({
          name: String(body.name || ""),
          station,
          port: body.port ? Number(body.port) : undefined,
        })
        return NextResponse.json({ success: true, printer })
      }
      case "connect":
        return NextResponse.json({ success: true, printer: await hub.connect(String(body.id)) })
      case "disconnect":
        return NextResponse.json({ success: true, printer: await hub.disconnect(String(body.id)) })
      case "remove":
        await hub.remove(String(body.id))
        return NextResponse.json({ success: true })
      case "clearJobs":
        hub.clearJobs(String(body.id))
        return NextResponse.json({ success: true })
      default:
        return NextResponse.json({ success: false, message: "Aksi tidak dikenal." }, { status: 400 })
    }
  } catch (error: unknown) {
    return NextResponse.json({ success: false, message: (error as Error).message }, { status: 400 })
  }
}
