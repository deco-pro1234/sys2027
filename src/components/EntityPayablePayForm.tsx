'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { payEntityPayables } from '@/app/actions/finance'
import { PaymentMethodSelect } from '@/components/LedgerPaymentMethodField'

function todayHkInput() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Hong_Kong' })
}

export default function EntityPayablePayForm({
  entityId,
  openTotal,
  paymentMethodOptions = [],
}: {
  entityId: string
  openTotal: number
  paymentMethodOptions?: string[]
}) {
  const router = useRouter()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setPending(true)
    setError('')
    try {
      const fd = new FormData(e.currentTarget)
      await payEntityPayables(entityId, fd)
      router.refresh()
      e.currentTarget.reset()
    } catch (err) {
      setError(err instanceof Error ? err.message : '付款失敗')
    } finally {
      setPending(false)
    }
  }

  if (!(openTotal > 0)) return null

  return (
    <form onSubmit={(e) => void onSubmit(e)} className="mt-3 space-y-2 rounded-xl bg-zinc-50 p-3 text-sm">
      <p className="text-xs text-zinc-500">
        輸入付款金額後，由最早到期的未付應付款開始攤還（可部分付款）。
      </p>
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="block text-xs">
          <span className="mb-1 block text-zinc-500">付款金額</span>
          <input
            name="amount"
            type="number"
            min="0.01"
            step="0.01"
            required
            className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
          />
        </label>
        <label className="block text-xs">
          <span className="mb-1 block text-zinc-500">付款日期</span>
          <input
            name="paidAt"
            type="date"
            required
            defaultValue={todayHkInput()}
            className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
          />
        </label>
        <PaymentMethodSelect options={paymentMethodOptions} label="付款方式" />
        <label className="block text-xs">
          <span className="mb-1 block text-zinc-500">備註</span>
          <input name="note" className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm" />
        </label>
      </div>
      {error ? <p className="text-sm text-red-600">{error}</p> : null}
      <button
        type="submit"
        disabled={pending}
        className="rounded-xl bg-zinc-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
      >
        {pending ? '處理中…' : '確認攤還應付'}
      </button>
    </form>
  )
}
