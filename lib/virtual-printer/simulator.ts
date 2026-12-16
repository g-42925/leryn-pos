import net from "node:net"
import dgram from "node:dgram"
import os from "node:os"
import { decodeEscPos, renderDecodedText, type DecodedJob } from "../escpos-decode.ts"

export type VirtualStation = "receipt" | "kitchen" | "bar"

export const DISCOVERY_PORT = 9199
export const DISCOVERY_PROBE = "LERYN_PRINTER_DISCOVERY_V1"
const MAX_JOBS = 50

export interface VirtualPrinterConfig {
  id: string
  name: string
  host: string
  port: number
  station: VirtualStation
  online: boolean
  createdAt: number
}

export interface VirtualPrintJob {
  id: string
  printerId: string
  receivedAt: number
  sourceIp: string
  byteLength: number
  bytesBase64: string
  decoded: DecodedJob
  text: string
}

export interface PublicVirtualPrinter extends VirtualPrinterConfig {
  jobCount: number
  connectedClients: number
}

function newId(prefix: string) {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`
}

/**
 * Satu printer thermal virtual. Mendengarkan TCP mentah seperti printer
 * jaringan ESC/POS (port 9100): byte yang masuk direkam per job lalu
 * didekode menjadi struk. Disconnect = berhenti mendengarkan sehingga
 * koneksi ditolak, seperti printer yang dimatikan/di luar jaringan.
 */
export class VirtualPrinter {
  config: VirtualPrinterConfig
  jobs: VirtualPrintJob[] = []
  private server: net.Server | null = null
  private sockets = new Set<net.Socket>()
  private clientCount = 0

  constructor(config: Omit<VirtualPrinterConfig, "createdAt" | "host"> & { host?: string }) {
    this.config = { host: "127.0.0.1", createdAt: Date.now(), ...config }
  }

  get id() {
    return this.config.id
  }

  get connectedClients() {
    return this.clientCount
  }

  async connect(): Promise<void> {
    if (this.server) return
    const server = net.createServer((socket) => {
      if (!this.server) {
        socket.destroy()
        return
      }
      this.clientCount++
      this.sockets.add(socket)
      const chunks: Buffer[] = []
      let finalized = false

      const finalize = () => {
        if (finalized) return
        finalized = true
        if (chunks.length > 0) {
          const bytes = Buffer.concat(chunks)
          const decoded = decodeEscPos(new Uint8Array(bytes))
          const job: VirtualPrintJob = {
            id: newId("job"),
            printerId: this.config.id,
            receivedAt: Date.now(),
            sourceIp: socket.remoteAddress?.replace("::ffff:", "") || "unknown",
            byteLength: bytes.length,
            bytesBase64: bytes.toString("base64"),
            decoded,
            text: renderDecodedText(decoded),
          }
          this.jobs.unshift(job)
          if (this.jobs.length > MAX_JOBS) this.jobs.length = MAX_JOBS
        }
      }

      socket.on("data", (chunk) => chunks.push(chunk))
      socket.on("end", finalize)
      socket.on("close", () => {
        finalize()
        this.clientCount = Math.max(0, this.clientCount - 1)
        this.sockets.delete(socket)
      })
      socket.on("error", () => {
        finalize()
      })
    })

    await new Promise<void>((resolve, reject) => {
      server.once("error", (err) => reject(err))
      server.listen(this.config.port, "0.0.0.0", () => {
        server.removeAllListeners("error")
        const addr = server.address()
        if (addr && typeof addr === "object" && this.config.port === 0) this.config.port = addr.port
        resolve()
      })
    })
    this.server = server
    this.config.online = true
  }

  async disconnect(): Promise<void> {
    this.config.online = false
    for (const socket of this.sockets) socket.destroy()
    this.sockets.clear()
    this.clientCount = 0
    const server = this.server
    this.server = null
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()))
    }
  }

  clearJobs() {
    this.jobs = []
  }

  toPublic(): PublicVirtualPrinter {
    return {
      ...this.config,
      jobCount: this.jobs.length,
      connectedClients: this.clientCount,
    }
  }
}

export class VirtualPrinterHub {
  private printers = new Map<string, VirtualPrinter>()
  private udp: dgram.Socket | null = null
  private nextPort = 9110

  async startDiscoveryResponder(): Promise<void> {
    if (this.udp) return
    const socket = dgram.createSocket({ type: "udp4", reuseAddr: true })
    await new Promise<void>((resolve, reject) => {
      socket.once("error", reject)
      socket.bind(DISCOVERY_PORT, () => {
        socket.removeAllListeners("error")
        try {
          socket.setBroadcast(true)
        } catch {
          // broadcast tidak tersedia di sebagian environment
        }
        resolve()
      })
    })
    socket.on("message", (msg, rinfo) => {
      if (msg.toString("utf8").trim() !== DISCOVERY_PROBE) return
      const payload = JSON.stringify({
        kind: "leryn-virtual-printer",
        printers: this.list().filter((p) => p.online),
      })
      socket.send(payload, rinfo.port, rinfo.address)
    })
    socket.on("error", () => {})
    this.udp = socket
  }

  list(): PublicVirtualPrinter[] {
    return Array.from(this.printers.values()).map((p) => p.toPublic())
  }

  get(id: string): VirtualPrinter | undefined {
    return this.printers.get(id)
  }

  async create(input: {
    name: string
    station: VirtualStation
    port?: number
  }): Promise<PublicVirtualPrinter> {
    const name = (input.name || "").trim() || `Virtual ${input.station}`
    const usedPorts = new Set(Array.from(this.printers.values()).map((p) => p.config.port))
    let port = Number(input.port) || 0
    if (port < 1) {
      while (usedPorts.has(this.nextPort)) this.nextPort++
      port = this.nextPort++
    } else if (usedPorts.has(port)) {
      throw new Error(`Port ${port} sudah dipakai printer virtual lain.`)
    }
    const printer = new VirtualPrinter({
      id: newId("vprinter"),
      name,
      port,
      station: input.station,
      online: false,
    })
    await printer.connect()
    this.printers.set(printer.id, printer)
    return printer.toPublic()
  }

  async connect(id: string): Promise<PublicVirtualPrinter> {
    const printer = this.printers.get(id)
    if (!printer) throw new Error("Printer virtual tidak ditemukan.")
    await printer.connect()
    return printer.toPublic()
  }

  async disconnect(id: string): Promise<PublicVirtualPrinter> {
    const printer = this.printers.get(id)
    if (!printer) throw new Error("Printer virtual tidak ditemukan.")
    await printer.disconnect()
    return printer.toPublic()
  }

  async remove(id: string): Promise<void> {
    const printer = this.printers.get(id)
    if (!printer) return
    await printer.disconnect()
    this.printers.delete(id)
  }

  jobs(id: string): VirtualPrintJob[] {
    return this.printers.get(id)?.jobs ?? []
  }

  clearJobs(id: string): void {
    this.printers.get(id)?.clearJobs()
  }

  async shutdown(): Promise<void> {
    for (const p of this.printers.values()) await p.disconnect()
    this.printers.clear()
    if (this.udp) {
      await new Promise<void>((resolve) => this.udp?.close(() => resolve()))
      this.udp = null
    }
  }
}

const globalKey = "__lerynVirtualPrinterHub" as const

/** Hub tunggal per proses (bertahan lintas hot-reload dev server). */
export function getVirtualPrinterHub(): VirtualPrinterHub {
  const g = globalThis as any
  if (!g[globalKey]) {
    const hub = new VirtualPrinterHub()
    hub.startDiscoveryResponder().catch(() => {})
    g[globalKey] = hub
  }
  return g[globalKey] as VirtualPrinterHub
}

export interface DiscoveredPrinter {
  kind: "virtual" | "network"
  name: string
  host: string
  port: number
  station?: VirtualStation
  virtualId?: string
}

/** Cari printer virtual yang online lewat UDP broadcast di jaringan lokal. */
export function probeVirtualPrinters(timeoutMs = 800): Promise<DiscoveredPrinter[]> {
  return new Promise((resolve) => {
    const found = new Map<string, DiscoveredPrinter>()
    const socket = dgram.createSocket("udp4")
    const done = () => {
      try {
        socket.close()
      } catch {}
      resolve(Array.from(found.values()))
    }
    const timer = setTimeout(done, timeoutMs)
    socket.on("error", () => {
      clearTimeout(timer)
      done()
    })
    socket.on("message", (msg) => {
      try {
        const data = JSON.parse(msg.toString("utf8"))
        if (data?.kind !== "leryn-virtual-printer" || !Array.isArray(data.printers)) return
        for (const p of data.printers) {
          found.set(`${p.id}`, {
            kind: "virtual",
            name: p.name,
            host: "127.0.0.1",
            port: p.port,
            station: p.station,
            virtualId: p.id,
          })
        }
      } catch {}
    })
    socket.bind(0, () => {
      socket.setBroadcast(true)
      const buf = Buffer.from(DISCOVERY_PROBE)
      for (const addr of localBroadcastAddresses()) {
        try {
          socket.send(buf, DISCOVERY_PORT, addr)
        } catch {}
      }
    })
  })
}

function localBroadcastAddresses(): string[] {
  const addrs = new Set<string>(["127.0.0.1"])
  try {
    const ifaces = os.networkInterfaces()
    for (const list of Object.values(ifaces)) {
      for (const info of list || []) {
        if (info.family !== "IPv4" || info.internal) continue
        const ip = info.address.split(".").map(Number)
        const mask = info.netmask.split(".").map(Number)
        const bcast = ip.map((oct, i) => (oct | (~mask[i] & 0xff)) & 0xff).join(".")
        addrs.add(bcast)
      }
    }
  } catch {}
  return Array.from(addrs)
}
