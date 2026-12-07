'use client'

import { useEffect, useRef } from 'react'
import { downloadQuotePdfFromElement } from '@/lib/quote-pdf-dom'

export default function AutoDownloadPdf({
  enabled,
  quoteNumber,
  rootId = 'quote-print-root',
}: {
  enabled: boolean
  quoteNumber: string
  rootId?: string
}) {
  const ran = useRef(false)

  useEffect(() => {
    if (!enabled || ran.current) return
    ran.current = true
    const timer = window.setTimeout(() => {
      const el = document.getElementById(rootId)
      if (!el) return
      void downloadQuotePdfFromElement(el as HTMLElement, `${quoteNumber}.pdf`).catch(() => undefined)
    }, 500)
    return () => window.clearTimeout(timer)
  }, [enabled, quoteNumber, rootId])

  return null
}
