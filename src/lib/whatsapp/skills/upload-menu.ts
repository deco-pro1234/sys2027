import { buildUploadMenuReply } from '@/lib/whatsapp/upload-menu'
import type { WhatsAppSkill } from './types'

export const uploadMenuSkill: WhatsAppSkill = {
  intent: 'upload_menu',
  pillar: 'upload',
  capability: null,
  label: '上傳清單',
  requiresConfirm: false,
  helpText: [
    '回「上傳」或「上傳清單」即可取得你可用的上傳指令。',
    '例如再回「收支入帳」取得網頁入帳連結。',
  ].join('\n'),

  async prepare(actor) {
    return {
      ok: true,
      immediate: true,
      replyText: buildUploadMenuReply(actor),
    }
  },

  async execute() {
    return { ok: false, replyText: '上傳清單無需確認。' }
  },
}
