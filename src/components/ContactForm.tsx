'use client'

import { useRef, useState, useTransition } from 'react'
import { isRedirectError } from 'next/dist/client/components/redirect-error'

type ContactFields = {
  name: string
  companyName: string
  title: string
  phone: string
  email: string
  address: string
  taxId: string
  note: string
}

type Props = {
  action: (formData: FormData) => Promise<void>
  submitLabel: string
  initial?: Partial<{
    [K in keyof ContactFields]: ContactFields[K] | null
  }>
  /** Show business-card Vision OCR (requires AI module + manageContacts). */
  enableOcr?: boolean
  /** Extra hidden fields (e.g. entityId when creating from entity tab). */
  hiddenFields?: Record<string, string>
}

const emptyFields: ContactFields = {
  name: '',
  companyName: '',
  title: '',
  phone: '',
  email: '',
  address: '',
  taxId: '',
  note: '',
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const s = String(reader.result || '')
      const b64 = s.includes(',') ? s.split(',')[1] : s
      resolve(b64 || '')
    }
    reader.onerror = () => reject(new Error('讀取圖片失敗'))
    reader.readAsDataURL(file)
  })
}

export default function ContactForm({
  action,
  submitLabel,
  initial,
  enableOcr = false,
  hiddenFields,
}: Props) {
  const [error, setError] = useState('')
  const [ocrMsg, setOcrMsg] = useState('')
  const [ocrBusy, setOcrBusy] = useState(false)
  const [pending, startTransition] = useTransition()
  const [fields, setFields] = useState<ContactFields>({
    ...emptyFields,
    name: initial?.name || '',
    companyName: initial?.companyName ?? '',
    title: initial?.title ?? '',
    phone: initial?.phone ?? '',
    email: initial?.email ?? '',
    address: initial?.address ?? '',
    taxId: initial?.taxId ?? '',
    note: initial?.note ?? '',
  })
  const fileRef = useRef<HTMLInputElement>(null)

  const inputClass =
    'w-full rounded-xl border border-zinc-200 bg-white px-3 py-2.5 text-base outline-none focus:border-zinc-900 sm:text-sm'

  function setField<K extends keyof ContactFields>(key: K, value: ContactFields[K]) {
    setFields((prev) => ({ ...prev, [key]: value }))
  }

  async function runOcr(file: File) {
    setOcrMsg('')
    setError('')
    setOcrBusy(true)
    try {
      const dataBase64 = await fileToBase64(file)
      const res = await fetch('/api/contacts/card-ocr', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dataBase64, mimeType: file.type || 'image/jpeg' }),
      })
      const json = (await res.json()) as ContactFields & { ok?: boolean; error?: string }
      if (!res.ok || !json.ok) {
        throw new Error(json.error || `辨識失敗（${res.status}）`)
      }
      setFields((prev) => ({
        name: json.name || prev.name,
        companyName: json.companyName || prev.companyName,
        title: json.title || prev.title,
        phone: json.phone || prev.phone,
        email: json.email || prev.email,
        address: json.address || prev.address,
        taxId: json.taxId || prev.taxId,
        note: json.note || prev.note,
      }))
      setOcrMsg('已填入辨識結果，請核對後儲存。')
    } catch (err) {
      setError(err instanceof Error ? err.message : '名片辨識失敗')
    } finally {
      setOcrBusy(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError('')
    const formData = new FormData(e.currentTarget)
    startTransition(async () => {
      try {
        await action(formData)
      } catch (err) {
        if (isRedirectError(err)) throw err
        setError(err instanceof Error ? err.message : '儲存失敗')
      }
    })
  }

  return (
    <form
      onSubmit={onSubmit}
      className="space-y-4 rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm"
    >
      {hiddenFields
        ? Object.entries(hiddenFields).map(([k, v]) => (
            <input key={k} type="hidden" name={k} value={v} />
          ))
        : null}

      {enableOcr ? (
        <div className="rounded-xl border border-dashed border-zinc-300 bg-zinc-50 p-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
            名片／聯絡人圖片辨識
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            上傳名片或截圖，AI 填入欄位後請人手核對（需開通 AI 板塊）。
          </p>
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/jpg,image/webp,.png,.jpg,.jpeg,.webp"
            className="mt-2 block w-full text-sm"
            disabled={ocrBusy || pending}
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) void runOcr(f)
            }}
          />
          {ocrBusy ? <p className="mt-2 text-xs text-zinc-600">辨識中…</p> : null}
          {ocrMsg ? <p className="mt-2 text-xs text-emerald-700">{ocrMsg}</p> : null}
        </div>
      ) : null}

      {(
        [
          { name: 'name' as const, label: '聯絡人姓名', required: true },
          { name: 'companyName' as const, label: '公司名稱' },
          { name: 'title' as const, label: '職銜' },
          { name: 'phone' as const, label: '電話', inputMode: 'tel' as const },
          { name: 'email' as const, label: '電郵', type: 'email' },
          { name: 'taxId' as const, label: '商業登記／稅號' },
        ] as const
      ).map((field) => (
        <div key={field.name}>
          <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-zinc-500">
            {field.label}
          </label>
          <input
            name={field.name}
            value={fields[field.name]}
            onChange={(e) => setField(field.name, e.target.value)}
            required={'required' in field ? field.required : false}
            type={'type' in field ? field.type : 'text'}
            inputMode={'inputMode' in field ? field.inputMode : undefined}
            className={inputClass}
          />
        </div>
      ))}
      <div>
        <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-zinc-500">
          地址
        </label>
        <textarea
          name="address"
          value={fields.address}
          onChange={(e) => setField('address', e.target.value)}
          rows={2}
          className={inputClass}
        />
      </div>
      <div>
        <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-zinc-500">
          備註
        </label>
        <textarea
          name="note"
          value={fields.note}
          onChange={(e) => setField('note', e.target.value)}
          rows={2}
          className={inputClass}
        />
      </div>
      {error ? <p className="text-sm text-red-600">{error}</p> : null}
      <button
        type="submit"
        disabled={pending || ocrBusy}
        className="w-full rounded-xl bg-zinc-900 px-5 py-3 text-sm font-semibold text-white disabled:opacity-50 sm:w-auto"
      >
        {pending ? '儲存中…' : submitLabel}
      </button>
    </form>
  )
}
