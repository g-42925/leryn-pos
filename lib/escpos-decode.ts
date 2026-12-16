const ESC = 0x1b
const GS = 0x1d
const NL = 0x0a

export interface DecodedLine {
  text: string
  align: "left" | "center" | "right"
  bold: boolean
  size: "normal" | "double"
}

export interface DecodedJob {
  lines: DecodedLine[]
  cut: boolean
  initCount: number
  bytes: number
  unknownCommands: number
}

/**
 * Dekoder aliran byte ESC/POS menjadi baris struk. Mendukung perintah yang
 * dipakai buildEscPos: ESC @ (init), ESC a (align), GS ! (size),
 * ESC E (bold), LF (baris baru) dan GS V (potong kertas).
 */
export function decodeEscPos(bytes: Uint8Array): DecodedJob {
  const lines: DecodedLine[] = []
  let current: DecodedLine = { text: "", align: "left", bold: false, size: "normal" }
  let cut = false
  let initCount = 0
  let unknownCommands = 0

  const flush = () => {
    lines.push(current)
    current = { text: "", align: "left", bold: false, size: "normal" }
  }

  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i]
    if (b === NL) {
      flush()
      continue
    }
    if (b === ESC && i + 1 < bytes.length) {
      const cmd = bytes[i + 1]
      if (cmd === 0x40) {
        initCount++
        flush()
        i++
        continue
      }
      if (cmd === 0x45 && i + 2 < bytes.length) {
        current.bold = bytes[i + 2] === 0x01
        i += 2
        continue
      }
      if (cmd === 0x61 && i + 2 < bytes.length) {
        const mode = bytes[i + 2]
        current.align = mode === 0x01 ? "center" : mode === 0x02 ? "right" : "left"
        i += 2
        continue
      }
    }
    if (b === GS && i + 1 < bytes.length) {
      const cmd = bytes[i + 1]
      if (cmd === 0x21 && i + 2 < bytes.length) {
        current.size = bytes[i + 2] === 0x11 ? "double" : "normal"
        i += 2
        continue
      }
      if (cmd === 0x56) {
        cut = true
        i++ // GS V diikuti 1 byte parameter
        continue
      }
    }
    if (b === ESC || b === GS) {
      unknownCommands++
      i++ // lewati 1 byte parameter
      continue
    }
    current.text += b >= 32 && b <= 126 ? String.fromCharCode(b) : "?"
  }
  if (current.text.length > 0) flush()
  return { lines, cut, initCount, bytes: bytes.length, unknownCommands }
}

/** Render job ter-decode menjadi teks struk polos (untuk preview di simulator). */
export function renderDecodedText(job: DecodedJob, paperWidth = 42): string {
  const pad = (text: string, align: DecodedLine["align"]) => {
    if (text.length >= paperWidth) return text
    if (align === "center") {
      const left = Math.floor((paperWidth - text.length) / 2)
      return " ".repeat(left) + text
    }
    if (align === "right") return " ".repeat(paperWidth - text.length) + text
    return text
  }
  return job.lines
    .map((l) => {
      const text = pad(l.text, l.align)
      if (l.size === "double") return text.split("").join(" ").trimEnd()
      return text
    })
    .join("\n")
}
