import { buildPersonalMenuReply } from '@/lib/whatsapp/personal-menu'
import type { WhatsAppSkill } from './types'

export const personalMenuSkill: WhatsAppSkill = {
  intent: 'personal_menu',
  pillar: 'personal',
  capability: null,
  label: '個人域清單',
  shortCodes: ['M', '個人域', '個人'],
  requiresConfirm: false,
  helpText: [
    '回「M」或「個人」即可取得個人記事／私帳短代號（M1–M4）。',
    '與公事分開：P／U 是公司；M 是個人。',
  ].join('\n'),

  async prepare(actor) {
    return {
      ok: true,
      immediate: true,
      replyText: await buildPersonalMenuReply(actor),
    }
  },

  async execute() {
    return { ok: false, replyText: '個人域清單無需確認。' }
  },
}
