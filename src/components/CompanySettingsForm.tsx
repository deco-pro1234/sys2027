'use client'

import { useState, useTransition } from 'react'
import { isRedirectError } from 'next/dist/client/components/redirect-error'
import EditModeControls, { fieldClass } from '@/components/EditModeControls'

type Profile = {
  companyName: string
  tagline: string | null
  address: string | null
  phone: string | null
  email: string | null
  website: string | null
  bankInfo: string | null
  defaultTerms: string | null
  defaultChangeOrderTerms: string | null
  defaultPaymentNoticeTerms: string | null
  paymentNoticeWorkingDays: number
  footerText: string | null
  logoDataUrl: string | null
  watermarkDataUrl: string | null
  signatureDataUrl: string | null
  whatsappDefaultGroupJid?: string | null
}

type Props = {
  action: (formData: FormData) => Promise<void>
  initial: Profile
}

async function fileToDataUrl(file: File, maxSide = 800): Promise<string> {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
  const w = Math.max(1, Math.round(bitmap.width * scale))
  const h = Math.max(1, Math.round(bitmap.height * scale))
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('無法處理圖片')
  ctx.drawImage(bitmap, 0, 0, w, h)
  return canvas.toDataURL('image/png')
}

export default function CompanySettingsForm({ action, initial }: Props) {
  const [editing, setEditing] = useState(false)
  const [formKey, setFormKey] = useState(0)
  const [logoPreview, setLogoPreview] = useState(initial.logoDataUrl || '')
  const [watermarkPreview, setWatermarkPreview] = useState(initial.watermarkDataUrl || '')
  const [signaturePreview, setSignaturePreview] = useState(initial.signatureDataUrl || '')
  const [logoDataUrl, setLogoDataUrl] = useState('')
  const [watermarkDataUrl, setWatermarkDataUrl] = useState('')
  const [signatureDataUrl, setSignatureDataUrl] = useState('')
  const [clearLogo, setClearLogo] = useState(false)
  const [clearWatermark, setClearWatermark] = useState(false)
  const [clearSignature, setClearSignature] = useState(false)
  const [error, setError] = useState('')
  const [ok, setOk] = useState('')
  const [pending, startTransition] = useTransition()

  function resetMediaFromInitial() {
    setLogoPreview(initial.logoDataUrl || '')
    setWatermarkPreview(initial.watermarkDataUrl || '')
    setSignaturePreview(initial.signatureDataUrl || '')
    setLogoDataUrl('')
    setWatermarkDataUrl('')
    setSignatureDataUrl('')
    setClearLogo(false)
    setClearWatermark(false)
    setClearSignature(false)
  }

  function cancelEdit() {
    setEditing(false)
    setError('')
    setOk('')
    resetMediaFromInitial()
    setFormKey((k) => k + 1)
  }

  async function onFile(file: File | null, kind: 'logo' | 'watermark' | 'signature') {
    if (!editing || !file) return
    if (!file.type.startsWith('image/')) {
      setError('請上傳圖片檔')
      return
    }
    if (file.size > 4_000_000) {
      setError('圖片請小於 4MB')
      return
    }
    const dataUrl = await fileToDataUrl(file, kind === 'signature' ? 600 : 800)
    if (kind === 'logo') {
      setLogoDataUrl(dataUrl)
      setLogoPreview(dataUrl)
      setClearLogo(false)
    } else if (kind === 'watermark') {
      setWatermarkDataUrl(dataUrl)
      setWatermarkPreview(dataUrl)
      setClearWatermark(false)
    } else {
      setSignatureDataUrl(dataUrl)
      setSignaturePreview(dataUrl)
      setClearSignature(false)
    }
  }

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!editing) return
    setError('')
    setOk('')
    const formData = new FormData(e.currentTarget)
    if (logoDataUrl) formData.set('logoDataUrl', logoDataUrl)
    if (watermarkDataUrl) formData.set('watermarkDataUrl', watermarkDataUrl)
    if (signatureDataUrl) formData.set('signatureDataUrl', signatureDataUrl)
    if (clearLogo) formData.set('clearLogo', '1')
    if (clearWatermark) formData.set('clearWatermark', '1')
    if (clearSignature) formData.set('clearSignature', '1')
    startTransition(async () => {
      try {
        await action(formData)
        setOk('已儲存')
        setEditing(false)
        setLogoDataUrl('')
        setWatermarkDataUrl('')
        setSignatureDataUrl('')
        setClearLogo(false)
        setClearWatermark(false)
        setClearSignature(false)
      } catch (err) {
        if (isRedirectError(err)) throw err
        setError(err instanceof Error ? err.message : '儲存失敗')
      }
    })
  }

  const inputClass = fieldClass(editing, 'text-base outline-none focus:border-zinc-900 sm:text-sm')

  return (
    <form
      key={formKey}
      onSubmit={onSubmit}
      className="space-y-4 rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-zinc-900">公司資料</h2>
          {!editing ? (
            <p className="mt-0.5 text-xs text-zinc-500">檢視中。按「編輯」後才可修改並儲存。</p>
          ) : null}
        </div>
        <EditModeControls
          editing={editing}
          pending={pending}
          onEdit={() => {
            setOk('')
            setError('')
            setEditing(true)
          }}
          onCancel={cancelEdit}
          saveLabel="儲存公司資料"
        />
      </div>

      {[
        { name: 'companyName', label: '公司名稱', value: initial.companyName, required: true },
        { name: 'tagline', label: '標語', value: initial.tagline || '' },
        { name: 'phone', label: '電話', value: initial.phone || '' },
        { name: 'email', label: '電郵', value: initial.email || '' },
        { name: 'website', label: '網站', value: initial.website || '' },
      ].map((field) => (
        <div key={field.name}>
          <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-zinc-500">
            {field.label}
          </label>
          <input
            name={field.name}
            defaultValue={field.value}
            required={field.required}
            readOnly={!editing}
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
          defaultValue={initial.address || ''}
          rows={2}
          readOnly={!editing}
          className={inputClass}
        />
      </div>

      <div>
        <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-zinc-500">
          預設付款方法／銀行資料
        </label>
        <textarea
          name="bankInfo"
          defaultValue={initial.bankInfo || ''}
          rows={3}
          readOnly={!editing}
          className={inputClass}
        />
      </div>

      <div>
        <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-zinc-500">
          預設報價條款細則
        </label>
        <textarea
          name="defaultTerms"
          defaultValue={initial.defaultTerms || ''}
          rows={4}
          readOnly={!editing}
          className={inputClass}
        />
      </div>

      <div>
        <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-zinc-500">
          預設後加／減單變更條款
        </label>
        <textarea
          name="defaultChangeOrderTerms"
          defaultValue={initial.defaultChangeOrderTerms || ''}
          rows={6}
          readOnly={!editing}
          placeholder={editing ? '留空則使用系統內建預設；建立後加單時會帶入，每張單仍可改。' : undefined}
          className={inputClass}
        />
        <p className="mt-1 text-[11px] text-zinc-500">
          用於後加單 PDF「變更條款」區塊。可在公司層改默認，亦可每張單覆寫。
        </p>
      </div>

      <div>
        <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-zinc-500">
          預設付款通知條款（中英）
        </label>
        <textarea
          name="defaultPaymentNoticeTerms"
          defaultValue={initial.defaultPaymentNoticeTerms || ''}
          rows={8}
          readOnly={!editing}
          placeholder={
            editing ? '留空則用系統內建中英條款；可用 {{N}} 代表工作日數。' : undefined
          }
          className={inputClass}
        />
        <p className="mt-1 text-[11px] text-zinc-500">
          用於項目「付款通知」PDF。發出後須於 N 個工作日內支付逾期款等條款可在此改默認。
        </p>
      </div>

      <div>
        <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-zinc-500">
          付款通知：逾期款工作日數 N
        </label>
        <input
          type="number"
          name="paymentNoticeWorkingDays"
          min={1}
          max={60}
          defaultValue={initial.paymentNoticeWorkingDays ?? 7}
          readOnly={!editing}
          className={inputClass}
        />
      </div>

      <div>
        <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-zinc-500">
          文件頁尾
        </label>
        <input
          name="footerText"
          defaultValue={initial.footerText || ''}
          readOnly={!editing}
          className={inputClass}
        />
      </div>

      <div>
        <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-zinc-500">
          WhatsApp 大眾群組 JID
        </label>
        <input
          name="whatsappDefaultGroupJid"
          defaultValue={initial.whatsappDefaultGroupJid || ''}
          readOnly={!editing}
          placeholder={editing ? '貼上真實群組 JID（須以 @g.us 結尾）' : undefined}
          className={inputClass}
        />
        <p className="mt-1 text-[11px] text-zinc-500">
          灰色提示字唔係真實 JID。項目未綁專屬群時，排程等營運提醒會發到此群；訊息會附項目編號以免混淆。取得方式見「設定
          → WhatsApp」。
        </p>
      </div>

      <div className="rounded-xl border border-zinc-100 bg-zinc-50 px-3 py-2 text-xs text-zinc-600">
        Ledger 多層分類請到{' '}
        <a href="/finance?tab=categories" className="font-semibold underline">
          財務 → 分類設置
        </a>
        （最多 4 層）。
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-zinc-500">
            LOGO（文件名頭）
          </label>
          {editing ? (
            <input
              type="file"
              accept="image/*"
              onChange={(e) => void onFile(e.target.files?.[0] || null, 'logo')}
              className="block w-full text-sm"
            />
          ) : null}
          {logoPreview && !clearLogo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logoPreview} alt="logo" className="mt-2 h-16 w-auto object-contain" />
          ) : (
            <p className="mt-2 text-xs text-zinc-400">未設定</p>
          )}
          {editing ? (
            <button
              type="button"
              className="mt-2 text-xs font-semibold text-red-600"
              onClick={() => {
                setClearLogo(true)
                setLogoPreview('')
                setLogoDataUrl('')
              }}
            >
              清除 LOGO
            </button>
          ) : null}
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-zinc-500">
            水印
          </label>
          {editing ? (
            <input
              type="file"
              accept="image/*"
              onChange={(e) => void onFile(e.target.files?.[0] || null, 'watermark')}
              className="block w-full text-sm"
            />
          ) : null}
          {watermarkPreview && !clearWatermark ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={watermarkPreview}
              alt="watermark"
              className="mt-2 h-16 w-auto object-contain opacity-40"
            />
          ) : (
            <p className="mt-2 text-xs text-zinc-400">未設定</p>
          )}
          {editing ? (
            <button
              type="button"
              className="mt-2 text-xs font-semibold text-red-600"
              onClick={() => {
                setClearWatermark(true)
                setWatermarkPreview('')
                setWatermarkDataUrl('')
              }}
            >
              清除水印
            </button>
          ) : null}
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-zinc-500">
            公司簽名／蓋印範本
          </label>
          {editing ? (
            <input
              type="file"
              accept="image/*"
              onChange={(e) => void onFile(e.target.files?.[0] || null, 'signature')}
              className="block w-full text-sm"
            />
          ) : null}
          {signaturePreview && !clearSignature ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={signaturePreview}
              alt="signature"
              className="mt-2 h-16 w-auto object-contain"
            />
          ) : (
            <p className="mt-2 text-xs text-zinc-400">未設定</p>
          )}
          <p className="mt-1 text-[11px] text-zinc-500">
            財務員／管理員在報價、訂單、後加單、付款通知、正式收據可勾選套入我方簽名位置。
          </p>
          {editing ? (
            <button
              type="button"
              className="mt-2 text-xs font-semibold text-red-600"
              onClick={() => {
                setClearSignature(true)
                setSignaturePreview('')
                setSignatureDataUrl('')
              }}
            >
              清除簽名範本
            </button>
          ) : null}
        </div>
      </div>

      {error ? <p className="text-sm text-red-600">{error}</p> : null}
      {ok ? <p className="text-sm text-emerald-700">{ok}</p> : null}
    </form>
  )
}
