declare module "qrcode-generator" {
  interface QRCode {
    addData(data: string, mode?: string): void
    make(): void
    getModuleCount(): number
    isDark(row: number, col: number): boolean
    createSvgTag(options?: {
      cellSize?: number
      margin?: number
      scalable?: boolean
      alt?: string
      title?: string
    }): string
    createDataURL(cellSize?: number, margin?: number): string
  }
  function qrcode(typeNumber: number, errorCorrectionLevel: "L" | "M" | "Q" | "H"): QRCode
  export = qrcode
}
