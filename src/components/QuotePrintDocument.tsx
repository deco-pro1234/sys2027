import {
  customerBlock,
  formatDocDate,
  formatHkd,
  ownerBlock,
  quoteTotal,
  type QuoteDocumentData,
} from '@/lib/quote-document'

export default function QuotePrintDocument({ data }: { data: QuoteDocumentData }) {
  const total = quoteTotal(data.lines)
  const company = data.company

  return (
    <article
      id="quote-print-root"
      className="relative mx-auto max-w-[210mm] bg-white px-6 py-8 text-zinc-900 shadow-sm sm:px-10"
    >
      {company?.watermarkDataUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={company.watermarkDataUrl}
          alt=""
          className="pointer-events-none absolute left-1/2 top-1/3 w-64 -translate-x-1/2 opacity-[0.07]"
        />
      ) : null}

      <header className="relative flex items-start justify-between gap-4 border-b border-zinc-200 pb-5">
        <div className="flex items-start gap-3">
          {company?.logoDataUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={company.logoDataUrl} alt="" className="h-14 w-auto object-contain" />
          ) : null}
          <div>
            <div className="text-lg font-semibold tracking-tight">
              {company?.companyName || '報價單'}
            </div>
            {company?.tagline ? (
              <div className="mt-0.5 text-sm text-zinc-500">{company.tagline}</div>
            ) : null}
            <div className="mt-2 space-y-0.5 text-xs leading-5 text-zinc-600">
              {company?.address ? <div>{company.address}</div> : null}
              <div>
                {[company?.phone, company?.email].filter(Boolean).join(' · ')}
              </div>
              {company?.website ? <div>{company.website}</div> : null}
            </div>
          </div>
        </div>
        <div className="text-right">
          <div className="text-xl font-semibold">報價單</div>
          <div className="mt-1 text-sm text-zinc-500">QUOTATION</div>
        </div>
      </header>

      <section className="relative mt-5 grid gap-4 text-sm sm:grid-cols-2">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500">編號</div>
          <div className="mt-1 font-medium">{data.quote.number}</div>
          <div className="mt-3 text-xs font-semibold uppercase tracking-wider text-zinc-500">日期</div>
          <div className="mt-1">{formatDocDate(data.quote.createdAt)}</div>
        </div>
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500">標題</div>
          <div className="mt-1 font-medium">{data.quote.title}</div>
        </div>
      </section>

      <section className="relative mt-6 grid gap-6 sm:grid-cols-2">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500">客戶資料</div>
          <pre className="mt-2 whitespace-pre-wrap font-sans text-sm leading-6 text-zinc-800">
            {customerBlock(data.customer)}
          </pre>
        </div>
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
            本公司負責人
          </div>
          <pre className="mt-2 whitespace-pre-wrap font-sans text-sm leading-6 text-zinc-800">
            {ownerBlock(data.owner, data.company)}
          </pre>
        </div>
      </section>

      <section className="relative mt-6 overflow-hidden rounded-xl border border-zinc-200">
        <table className="w-full text-left text-sm">
          <thead className="bg-zinc-900 text-xs uppercase tracking-wider text-white">
            <tr>
              <th className="px-3 py-2.5 font-medium">說明</th>
              <th className="px-3 py-2.5 font-medium">數量</th>
              <th className="px-3 py-2.5 font-medium">單價</th>
              <th className="px-3 py-2.5 text-right font-medium">小計</th>
            </tr>
          </thead>
          <tbody>
            {data.lines.map((line, i) => (
              <tr key={i} className="border-t border-zinc-100">
                <td className="px-3 py-2.5">{line.description}</td>
                <td className="px-3 py-2.5">{line.quantity}</td>
                <td className="px-3 py-2.5">{formatHkd(line.unitPrice)}</td>
                <td className="px-3 py-2.5 text-right">{formatHkd(line.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="border-t border-zinc-200 bg-zinc-50 px-3 py-3 text-right text-sm font-semibold">
          合計 {formatHkd(total)}
        </div>
      </section>

      {data.quote.notes ? (
        <section className="relative mt-6">
          <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500">備註</div>
          <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-zinc-700">{data.quote.notes}</p>
        </section>
      ) : null}

      {data.installments.length > 0 ? (
        <section className="relative mt-6">
          <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500">付款期數</div>
          <table className="mt-2 w-full text-left text-sm">
            <thead>
              <tr className="border-b border-zinc-200 text-xs text-zinc-500">
                <th className="py-2 font-medium">期數</th>
                <th className="py-2 font-medium">比例</th>
                <th className="py-2 text-right font-medium">金額</th>
              </tr>
            </thead>
            <tbody>
              {data.installments.map((item, i) => (
                <tr key={i} className="border-b border-zinc-100">
                  <td className="py-2">{item.label}</td>
                  <td className="py-2">{item.percent}%</td>
                  <td className="py-2 text-right">{formatHkd(item.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ) : null}

      {data.quote.terms ? (
        <section className="relative mt-6">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
            條款及細則 Terms &amp; Conditions
          </div>
          <p className="mt-2 whitespace-pre-wrap text-[11px] leading-5 text-zinc-600">
            {data.quote.terms}
          </p>
        </section>
      ) : null}

      {data.quote.paymentMethod || company?.bankInfo ? (
        <section className="relative mt-6">
          <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500">付款方法</div>
          <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-zinc-700">
            {data.quote.paymentMethod || company?.bankInfo}
          </p>
        </section>
      ) : null}

      {(company?.footerText || company?.companyName) && (
        <footer className="relative mt-10 border-t border-zinc-200 pt-4 text-center text-xs text-zinc-500">
          {company.footerText || company.companyName}
        </footer>
      )}
    </article>
  )
}
