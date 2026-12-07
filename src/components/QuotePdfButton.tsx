'use client'

import { useState } from 'react'
import { jsPDF } from 'jspdf'
import html2canvas from 'html2canvas'

type Props = {
  quoteId: string
  quoteNumber: string
}

export default function QuotePdfButton({ quoteId, quoteNumber }: Props) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function downloadFromPrintView() {
    setBusy(true)
    setError('')
    const iframe = document.createElement('iframe')
    iframe.style.position = 'fixed'
    iframe.style.left = '-10000px'
    iframe.style.top = '0'
    iframe.style.width = '794px'
    iframe.style.height = '1600px'
    iframe.style.border = '0'
    iframe.style.opacity = '0'
    iframe.style.pointerEvents = 'none'
    document.body.appendChild(iframe)

    try {
      await new Promise<void>((resolve, reject) => {
        iframe.onload = () => resolve()
        iframe.onerror = () => reject(new Error('預覽載入失敗'))
        iframe.src = `/quotes/${quoteId}/print?embed=1`
      })

      const docEl = iframe.contentDocument
      const target = docEl?.getElementById('quote-print-root')
      if (!target) throw new Error('找不到報價內容')

      await new Promise((r) => setTimeout(r, 500))

      const canvas = await html2canvas(target, {
        scale: 2,
        useCORS: true,
        backgroundColor: '#ffffff',
        windowWidth: 794,
      })

      const img = canvas.toDataURL('image/jpeg', 0.92)
      const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' })
      const pageW = pdf.internal.pageSize.getWidth()
      const pageH = pdf.internal.pageSize.getHeight()
      const imgW = pageW
      const imgH = (canvas.height * pageW) / canvas.width

      let heightLeft = imgH
      let position = 0
      pdf.addImage(img, 'JPEG', 0, position, imgW, imgH)
      heightLeft -= pageH
      while (heightLeft > 2) {
        position -= pageH
        pdf.addPage()
        pdf.addImage(img, 'JPEG', 0, position, imgW, imgH)
        heightLeft -= pageH
      }

      pdf.save(`${quoteNumber}.pdf`)
    } catch (err) {
      setError(err instanceof Error ? err.message : '產生 PDF 失敗')
    } finally {
      iframe.remove()
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={downloadFromPrintView}
          disabled={busy}
          className="rounded-xl bg-zinc-900 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
        >
          {busy ? '產生中…' : '下載 PDF'}
        </button>
        <a
          href={`/quotes/${quoteId}/print`}
          target="_blank"
          rel="noreferrer"
          className="rounded-xl bg-zinc-100 px-3 py-2 text-sm font-semibold text-zinc-800"
        >
          預覽／列印
        </a>
      </div>
      {error ? <p className="text-xs text-red-600">{error}</p> : null}
    </div>
  )
}
