"use client"

import { useEffect } from "react"

export function ClientPrintAction() {
  useEffect(() => {
    // Memberikan sedikit waktu render agar font dan CSS ter-load sempurna
    const timeout = setTimeout(() => {
      window.print()
    }, 500)

    // Menutup tab/window popup jika dialog print di cancel atau setelah print selesai
    // Catatan: window.close() terkadang tidak diizinkan browser jika tab bukan hasil window.open()
    // tapi karena kita akan buka via window.open, ini akan bekerja.
    const handleAfterPrint = () => {
      window.close()
    }

    window.addEventListener("afterprint", handleAfterPrint)

    return () => {
      clearTimeout(timeout)
      window.removeEventListener("afterprint", handleAfterPrint)
    }
  }, [])

  return null
}
