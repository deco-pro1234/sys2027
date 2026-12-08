import { buildPullMenuReply } from '@/lib/whatsapp/pull-menu'
import type { WhatsAppSkill } from './types'

export const pullMenuSkill: WhatsAppSkill = {
  intent: 'pull_menu',
  pillar: 'pull',
  capability: null,
  label: '拉取清單',
  requiresConfirm: false,
  helpText: [
    '回「拉取」、「報表」或「拉取清單」即可取得你可用的拉取指令。',
    '再回清單內的指令名稱（例如「綜合財務報表」「報價單 Q-xxx」）取得 PDF 連結。',
  ].join('\n'),

  async prepare(actor) {
    return {
      ok: true,
      immediate: true,
      replyText: buildPullMenuReply(actor),
    }
  },

  async execute() {
    return { ok: false, replyText: '拉取清單無需確認。' }
  },
}
