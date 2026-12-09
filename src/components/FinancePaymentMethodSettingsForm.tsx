'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { saveLedgerPaymentMethods } from '@/app/actions/company'
import {
  DEFAULT_LEDGER_PAYMENT_METHODS,
  serializePaymentMethodList,
} from '@/lib/ledger-payment-methods'

export default function FinancePaymentMethodSettingsForm({
  initialMethods,
}: {
  initialMethods: string[]
}) {
  const router = useRouter()
  const [text, setText] = useState(
    (initialMethods.length ? initialMethods : [...DEFAULT_LEDGER_PAYMENT_METHODS]).join('\n')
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
      fd.set('ledgerPaymentMethods', serializePaymentMethodList(text.split(/\r?\n/)))
      await saveLedgerPaymentMethods(fd)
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
        <h2 className="text-sm font-semibold text-zinc-900">付款方式選單</h2>
        <p className="mt-1 text-xs text-zinc-500">
          供收支帳目後補／修改、應付款標已付、登記收款共用。每行一項；與分類樹分開。留空儲存會還原系統預設。
        </p>
      </div>
      <form onSubmit={(e) => void onSubmit(e)} className="mt-3 space-y-3">
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={8}
          className="w-full rounded-xl border border-zinc-200 px-3 py-2.5 font-mono text-sm"
          placeholder={DEFAULT_LEDGER_PAYMENT_METHODS.join('\n')}
        />
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="submit"
            disabled={pending}
            className="rounded-xl bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
          >
            {pending ? '儲存中…' : '儲存付款方式'}
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={() => setText(DEFAULT_LEDGER_PAYMENT_METHODS.join('\n'))}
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
