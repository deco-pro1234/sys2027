'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { saveLedgerFundPools } from '@/app/actions/company'
import {
  DEFAULT_LEDGER_FUND_POOLS,
  serializeFundPoolList,
} from '@/lib/ledger-fund-pools'

export default function FinanceFundPoolSettingsForm({
  initialPools,
}: {
  initialPools: string[]
}) {
  const router = useRouter()
  const [text, setText] = useState(
    (initialPools.length ? initialPools : [...DEFAULT_LEDGER_FUND_POOLS]).join('\n')
  )
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [ok, setOk] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setPending(true)
    setError('')
    setOk(false)
    try {
      const fd = new FormData()
      fd.set('ledgerFundPools', serializeFundPoolList(text.split(/\r?\n/)))
      await saveLedgerFundPools(fd)
      setOk(true)
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : '儲存失敗')
    } finally {
      setPending(false)
    }
  }

  return (
    <section className="rounded-2xl border border-zinc-200 bg-white p-4">
      <div>
        <h2 className="text-sm font-semibold text-zinc-900">資金池選單</h2>
        <p className="mt-1 text-xs text-zinc-500">
          紀錄款項來自／進入哪個資金池（現金庫、銀行戶口等），與「付款方式」（轉賬／FPS／現金渠道）不同。每行一項。
        </p>
      </div>
      <form onSubmit={(e) => void onSubmit(e)} className="mt-3 space-y-3">
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={8}
          className="w-full rounded-xl border border-zinc-200 px-3 py-2.5 font-mono text-sm"
          placeholder={DEFAULT_LEDGER_FUND_POOLS.join('\n')}
        />
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="submit"
            disabled={pending}
            className="rounded-xl bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
          >
            {pending ? '儲存中…' : '儲存資金池'}
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={() => setText(DEFAULT_LEDGER_FUND_POOLS.join('\n'))}
            className="rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs font-semibold text-zinc-700"
          >
            還原預設
          </button>
          {ok ? <span className="text-xs text-emerald-700">已儲存</span> : null}
          {error ? <span className="text-xs text-red-600">{error}</span> : null}
        </div>
      </form>
    </section>
  )
}
