import type { SessionUser } from '@/lib/auth'
import { isModuleActive } from '@/lib/modules'
import { canUsePersonalWorkspace } from '@/lib/roles'

export type PersonalAccessOk = { ok: true }
export type PersonalAccessDenied = {
  ok: false
  kind: 'unsupported' | 'forbidden'
  replyText: string
}

/** Gate for WhatsApp personal-domain skills（公司板塊 + 用戶座位）. */
export async function requirePersonalWhatsAppAccess(
  actor: SessionUser
): Promise<PersonalAccessOk | PersonalAccessDenied> {
  if (!(await isModuleActive('personal'))) {
    return {
      ok: false,
      kind: 'unsupported',
      replyText:
        '公司尚未開通「個人記事／私帳」板塊。公事請用「P」／「U」；開通後管理員可於「用戶」勾選座位。',
    }
  }
  if (!canUsePersonalWorkspace(actor)) {
    return {
      ok: false,
      kind: 'forbidden',
      replyText:
        '你的帳號未開放個人域座位。請聯絡管理員於「用戶」設定勾選「可使用個人記事／私帳」。公事請用「P」／「U」。',
    }
  }
  return { ok: true }
}
