import net from "node:net"
import os from "node:os"
import {
  probeVirtualPrinters,
  getVirtualPrinterHub,
  type DiscoveredPrinter,
} from "@/lib/virtual-printer/simulator"

const RAW_PRINT_PORTS = [9100]

function tcpProbe(host: string, port: number, timeoutMs: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = new net.Socket()
    let settled = false
    const done = (ok: boolean) => {
      if (settled) return
      settled = true
      socket.destroy()
      resolve(ok)
    }
    socket.setTimeout(timeoutMs)
    socket.once("connect", () => done(true))
    socket.once("timeout", () => done(false))
    socket.once("error", () => done(false))
    socket.connect(port, host)
  })
}

function localSubnets(): string[] {
  const prefixes = new Set<string>()
  try {
    for (const list of Object.values(os.networkInterfaces())) {
      for (const info of list || []) {
        if (info.family !== "IPv4" || info.internal) continue
        const [a, b, c] = info.address.split(".")
        prefixes.add(`${a}.${b}.${c}`)
      }
    }
  } catch {}
  return Array.from(prefixes)
}

/**
 * Cari printer thermal di jaringan:
 * - virtual: printer simulator yang online (UDP discovery + daftar hub lokal)
 * - network: perangkat dengan port raw ESC/POS (9100) terbuka di subnet lokal
 */
export async function discoverPrinters(options?: {
  extraHosts?: string[]
  ports?: number[]
  scan?: boolean
  timeoutMs?: number
}): Promise<DiscoveredPrinter[]> {
  const ports = options?.ports ?? RAW_PRINT_PORTS
  const timeoutMs = options?.timeoutMs ?? 350
  const doScan = options?.scan ?? true

  const virtualFromUdp = await probeVirtualPrinters(Math.min(timeoutMs * 2, 800))
  const hub = getVirtualPrinterHub()
  const virtualList: DiscoveredPrinter[] = hub.list().map((p) => ({
    kind: "virtual",
    name: p.name,
    host: p.host,
    port: p.port,
    station: p.station,
    virtualId: p.id,
  }))

  const virtualByPort = new Map<number, DiscoveredPrinter>()
  for (const p of [...virtualList, ...virtualFromUdp]) {
    if (p.kind === "virtual") virtualByPort.set(p.port, p)
  }

  const network: DiscoveredPrinter[] = []
  if (doScan) {
    const localIps = new Set<string>(["127.0.0.1"])
    try {
      for (const list of Object.values(os.networkInterfaces())) {
        for (const info of list || []) {
          if (info.family === "IPv4") localIps.add(info.address)
        }
      }
    } catch {}

    const hosts: string[] = ["127.0.0.1"]
    for (const prefix of localSubnets()) {
      for (let i = 1; i <= 254; i++) hosts.push(`${prefix}.${i}`)
    }
    for (const h of options?.extraHosts ?? []) hosts.push(h)

    const targets: { host: string; port: number }[] = []
    for (const host of new Set(hosts)) {
      for (const port of ports) targets.push({ host, port })
    }

    let cursor = 0
    const worker = async () => {
      while (cursor < targets.length) {
        const t = targets[cursor++]
        const ok = await tcpProbe(t.host, t.port, timeoutMs)
        if (!ok) continue
        // Printer virtual lokal juga terbuka di 0.0.0.0:port — jangan duplikat.
        if (localIps.has(t.host) && virtualByPort.has(t.port)) continue
        network.push({
          kind: "network",
          name: `Printer ${t.host}:${t.port}`,
          host: t.host,
          port: t.port,
        })
      }
    }
    await Promise.all(Array.from({ length: 64 }, () => worker()))
  }

  return [...Array.from(virtualByPort.values()), ...network]
}
