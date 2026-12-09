export type ScheduleAttachmentView = {
  id: string
  fileUrl: string
  fileName: string | null
  sourceName: string | null
  size: number | null
}

export type ScheduleItemView = {
  id: string
  kind: string
  title: string
  location: string | null
  notes: string | null
  startsAt: string
  endsAt: string | null
  completedAt: string | null
  attachments: ScheduleAttachmentView[]
}
