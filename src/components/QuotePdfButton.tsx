'use client'

import { useState } from 'react'
import { jsPDF } from 'jspdf'
import html2canvas from 'html2canvas'

type Props = {
  quoteId: string
  quoteNumber: string
}

function waitForImages(root: HTMLElement) {
  const images = Array.from(root.querySelectorAll('img'))
  return Promise.all(
    images.map(
      (img) =>
        new Promise<void>((resolve) => {
          if (img.complete) {
            resolve()
            return
          }
          img.onload = () => resolve()
          img.onerror = () => resolve()
        })
    )
  )
}

export default function QuotePdfButton({ quoteId, quoteNumber }: Props) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function downloadFromPrintView() {
    setBusy(true)
    setError('')
    const iframe = document.createElement('iframe')
    iframe.setAttribute('aria-hidden', 'true')
    iframe.style.position = 'fixed'
    iframe.style.left = '-10000px'
    iframe.style.top = '0'
    iframe.style.width = '794px'
    iframe.style.height = '2000px'
    iframe.style.border = '0'
    iframe.style.opacity = '0'
    iframe.style.pointerEvents = 'none'
    document.body.appendChild(iframe)

    try {
      await new Promise<void>((resolve, reject) => {
        const timer = window.setTimeout(() => reject(new Error('預覽載入逾時')), 20000)
        iframe.onload = () => {
          window.clearTimeout(timer)
          resolve()
        }
        iframe.onerror = () => {
          window.clearTimeout(timer)
          reject(new Error('預覽載入失敗'))
        }
        iframe.src = `/quotes/${quoteId}/print?embed=1`
      })

      const docEl = iframe.contentDocument
      const target = docEl?.getElementById('quote-print-root')
      if (!target) throw new Error('找不到報價內容')

      await waitForImages(target)
      await new Promise((r) => setTimeout(r, 250))

      // Isolate from page Tailwind (oklch/lab) — only keep styles inside print root.
      const canvas = await html2canvas(target, {
        scale: 2,
        useCORS: true,
        allowTaint: true,
        backgroundColor: '#ffffff',
        windowWidth: 794,
        logging: false,
        onclone: (clonedDoc) => {
          const sheets = Array.from(clonedDoc.querySelectorAll('link[rel="stylesheet"], style'))
          for (const node of sheets) {
            const text = node.textContent || ''
            // Drop app Tailwind sheets that use lab()/oklch — keep our qp print CSS.
            if (
              node instanceof HTMLLinkElement ||
              (text.includes('oklch(') || text.includes('lab(')) && !text.includes('#quote-print-root')
            ) {
              node.remove()
            }
          }
          clonedDoc.body.style.background = '#ffffff'
          clonedDoc.body.style.color = '#18181b'
        },
      })

      const img = canvas.toDataURL('image/jpeg', 0.95)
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
      const message = err instanceof Error ? err.message : '產生 PDF 失敗'
      setError(
        message.includes('lab') || message.includes('oklch') || message.includes('color function')
          ? '下載 PDF 失敗（瀏覽器色彩不相容）。請改用「預覽／列印」→ 另存 PDF。'
          : message
      )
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
