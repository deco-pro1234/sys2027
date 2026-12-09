import type { EntityAttachmentThumb } from '@/components/EntityAttachmentGallery'

export type EntityContractAttachmentView = EntityAttachmentThumb

export type EntityContractView = {
  id: string
  title: string
  counterparty: string | null
  status: 'DRAFT' | 'ACTIVE' | 'EXPIRED' | 'TERMINATED'
  startAtInput: string
  endAtInput: string
  startAtLabel: string | null
  endAtLabel: string | null
  note: string | null
  attachments: EntityContractAttachmentView[]
}

export const ENTITY_CONTRACT_STATUS_LABEL: Record<
  EntityContractView['status'],
  string
> = {
  DRAFT: '草稿',
  ACTIVE: '生效',
  EXPIRED: '已到期',
  TERMINATED: '已終止',
}
