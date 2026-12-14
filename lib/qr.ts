import qrcode from "qrcode-generator"

/**
 * Render QR sebagai string SVG (tanpa dependensi biner), aman dipakai di server
 * maupun klien. Ukuran sel mengikuti `cellSize` dalam piksel.
 */
export function qrSvg(text: string, cellSize = 6, margin = 4): string {
  const qr = qrcode(0, "M")
  qr.addData(text)
  qr.make()
  return qr.createSvgTag({ cellSize, margin, scalable: true })
}
