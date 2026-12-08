import { randomUUID } from 'crypto'
import { can } from '@/lib/roles'
import { sendTextMessage } from '@/lib/whatsapp/gateway'
import { resolveWhatsAppActor } from '@/lib/whatsapp/actor'
import {
  clearPendingAction,
  getPendingAction,
  isCancelText,
  isConfirmText,
  setPendingAction,
} from '@/lib/whatsapp/pending'
import { analyzeWhatsAppText } from '@/lib/whatsapp/ai/analyze'
import { polishWhatsAppReply } from '@/lib/whatsapp/ai/polish'
import { getSkill } from '@/lib/whatsapp/skills/registry'
import { buildHelpReply } from '@/lib/whatsapp/help-guide'
import type { SessionUser } from '@/lib/auth'

export type InboundPayload = {
  eventId?: string
  projectId?: string
  chatType?: string
  chatId?: string
  senderPhone?: string
  text?: string
  timestamp?: number | string
}

async function reply(to: string, text: string, eventId: string) {
  if (!process.env.WA_PROJECT_TOKEN?.trim()) {
    return { ok: false as const, skipped: true as const, error: 'WA_PROJECT_TOKEN missing' }
  }
  const polished = await polishWhatsAppReply(text)
  try {
    const res = await sendTextMessage({
      to,
      text: polished,
      idempotencyKey: `inbound-reply:${eventId}:${randomUUID().slice(0, 8)}`,
      priority: 'conversation',
    })
    return { ok: res.ok, status: res.status, json: res.json }
  } catch (err) {
    return { ok: false as const, error: err instanceof Error ? err.message : 'send_failed' }
  }
}

async function handleConfirm(actor: SessionUser, address: string, eventId: string) {
  const pending = await getPendingAction(address)
  if (!pending || pending.userId !== actor.userId) {
    await reply(address, '目前沒有待確認的操作。可直接說明你想做什麼。', eventId)
    return
  }
  const skill = getSkill(pending.intent as Parameters<typeof getSkill>[0])
  if (!skill) {
    await clearPendingAction(address)
    await reply(address, '待確認操作已失效，請重新發送。', eventId)
    return
  }
  if (skill.capability && !can(actor, skill.capability)) {
    await clearPendingAction(address)
    await reply(address, `你的帳號無權完成「${skill.label}」。`, eventId)
    return
  }
  const result = await skill.execute(actor, pending.payload as Record<string, unknown>)
  await clearPendingAction(address)
  await reply(address, result.replyText, eventId)
}

async function handleCancel(address: string, eventId: string) {
  const pending = await getPendingAction(address)
  if (!pending) {
    await reply(address, '沒有進行中的操作需要取消。', eventId)
    return
  }
  await clearPendingAction(address)
  await reply(address, '已取消。', eventId)
}

/**
 * After HMAC + dedupe store: resolve actor (whitelist + role),
 * run heuristic (optional LLM) intent, enforce capability.
 * Three pillars: remind / pull / upload — pulls reply immediately;
 * upload_menu / open_ledger_entry reply with menu or web links;
 * other remind + upload writes still use confirm-before-write.
 */
export async function processInboundEvent(payload: InboundPayload) {
  const eventId = String(payload.eventId || '')
  const text = String(payload.text || '').trim()
  const resolved = await resolveWhatsAppActor(payload.senderPhone)

  if (!resolved.ok) {
    // Do not tip off non-whitelist numbers with capability details.
    if (resolved.address && process.env.WA_PROJECT_TOKEN) {
      await reply(
        resolved.address,
        '此號碼未在系統白名單，或尚未綁定用戶。請聯絡管理員於「用戶」頁加入 WhatsApp 白名單。',
        eventId || randomUUID()
      )
    }
    return { handled: false, reason: resolved.reason }
  }

  const { actor, address } = resolved
  if (!text) {
    await reply(address, buildHelpReply(actor, undefined, { phoneDigits: address }), eventId)
    return { handled: true, reason: 'empty_text_help' }
  }

  if (isConfirmText(text)) {
    await handleConfirm(actor, address, eventId)
    return { handled: true, reason: 'confirm' }
  }
  if (isCancelText(text)) {
    await handleCancel(address, eventId)
    return { handled: true, reason: 'cancel' }
  }

  // New intent replaces any previous pending draft.
  const analysis = await analyzeWhatsAppText(text)

  if (analysis.intent === 'help' || analysis.intent === 'unknown') {
    const focusRaw = analysis.fields?.focusIntent
    const focus =
      analysis.intent === 'unknown'
        ? undefined
        : typeof focusRaw === 'string'
          ? (focusRaw as Parameters<typeof buildHelpReply>[1])
          : undefined
    const guide = buildHelpReply(actor, focus, { phoneDigits: address })
    const text =
      analysis.intent === 'unknown'
        ? [
            '未能對應系統指令（本助手只處理營運指令，不提供閒聊／私人記事）。',
            '',
            guide,
          ].join('\n')
        : guide
    await reply(address, text, eventId)
    return { handled: true, reason: analysis.intent }
  }

  const skill = getSkill(analysis.intent)
  if (!skill) {
    await reply(address, buildHelpReply(actor, undefined, { phoneDigits: address }), eventId)
    return { handled: true, reason: 'no_skill' }
  }

  if (skill.capability && !can(actor, skill.capability)) {
    await reply(
      address,
      [
        `你的帳號無權使用「${skill.label}」。`,
        `角色：${actor.role}`,
        '',
        '回「幫助」查看你可用的指令說明。',
      ].join('\n'),
      eventId
    )
    return { handled: true, reason: 'forbidden' }
  }

  const prepared = await skill.prepare(actor, analysis)
  if (!prepared.ok) {
    await reply(address, prepared.replyText, eventId)
    return { handled: true, reason: prepared.kind }
  }

  if (prepared.immediate === true) {
    await reply(address, prepared.replyText, eventId)
    return { handled: true, reason: 'immediate' }
  }

  await setPendingAction({
    address,
    userId: actor.userId,
    intent: prepared.intent,
    payload: prepared.payload,
    previewText: prepared.previewText,
  })
  await reply(address, prepared.previewText, eventId)
  return { handled: true, reason: 'awaiting_confirm' }
}
