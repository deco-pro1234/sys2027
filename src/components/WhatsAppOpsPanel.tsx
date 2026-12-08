'use client'

import { useState, useTransition } from 'react'
import {
  probeWhatsAppGatewayAction,
  syncWhatsAppRoutingAction,
} from '@/app/actions/whatsapp'

export default function WhatsAppOpsPanel() {
  const [pending, startTransition] = useTransition()
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [probe, setProbe] = useState<string>('')

  function sync() {
    setError('')
    setMessage('')
    startTransition(async () => {
      try {
        await syncWhatsAppRoutingAction()
        setMessage('已同步白名單／群組至 Gateway。')
      } catch (err) {
        setError(err instanceof Error ? err.message : '同步失敗')
      }
    })
  }

  function probeGateway() {
    setError('')
    setProbe('')
    startTransition(async () => {
      try {
        const result = await probeWhatsAppGatewayAction()
        setProbe(JSON.stringify(result, null, 2))
        if (result.healthError || result.routingError) {
          setError(
            [result.healthError, result.routingError].filter(Boolean).join('；') || '探測有警告'
          )
        } else {
          setMessage('Gateway health／routing 正常。')
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : '探測失敗')
      }
    })
  }

  return (
    <section className="space-y-3 rounded-2xl border border-zinc-200 bg-white p-5">
      <h2 className="text-sm font-semibold text-zinc-900">營運操作</h2>
      <p className="text-xs text-zinc-500">
        將本系統用戶電話與群組 JID 推送到 Gateway routing；並可探測 health。
      </p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={pending}
          onClick={sync}
          className="rounded-xl bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
        >
          {pending ? '處理中…' : '同步 Routing 至 Gateway'}
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={probeGateway}
          className="rounded-xl border border-zinc-200 bg-white px-4 py-2.5 text-sm font-semibold text-zinc-800 disabled:opacity-50"
        >
          探測 Gateway
        </button>
      </div>
      {message ? <p className="text-sm text-emerald-700">{message}</p> : null}
      {error ? <p className="text-sm text-red-600">{error}</p> : null}
      {probe ? (
        <pre className="max-h-64 overflow-auto rounded-xl bg-zinc-50 p-3 text-[11px] text-zinc-700">
          {probe}
        </pre>
      ) : null}
    </section>
  )
}
