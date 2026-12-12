import Link from 'next/link'
import type { ReactNode } from 'react'
import { formatHkDate } from '@/lib/working-days'
import {
  classifyDueUrgency,
  dueUrgencyLabel,
  dueUrgencyMetaClass,
  dueUrgencyRowClass,
  dueUrgencyTitleClass,
  type DueUrgency,
} from '@/lib/due-urgency'

export type ProjectListCardData = {
  id: string
  code: string
  title: string
  /** Prefer Set／進場 date, then startDate, then createdAt. */
  date: Date | string | null | undefined
  /** Deadline used for urgency paint (prefer endDate, else card date without createdAt). */
  dueAt?: Date | string | null
  /** Skip urgency for archived / completed projects. */
  urgencySkip?: boolean
  customerName?: string | null
  companyName?: string | null
  ownerName?: string | null
  href?: string
  trailing?: ReactNode
  metaExtra?: ReactNode
  className?: string
}

/** Shared project list/card: 日期／報價標題 + 公司名＋聯絡人 + 項目編號＋負責人 */
export default function ProjectListCard({
  id,
  code,
  title,
  date,
  dueAt,
  urgencySkip = false,
  customerName,
  companyName,
  ownerName,
  href,
  trailing,
  metaExtra,
  className = '',
}: ProjectListCardData) {
  const dateLabel = formatHkDate(date)
  const headline = dateLabel !== '—' ? `${dateLabel}／${title}` : title

  const party = [companyName, customerName].filter(Boolean).join(' · ') || null
  const refLine = [code, ownerName ? `負責人 ${ownerName}` : null]
    .filter(Boolean)
    .join(' · ')

  const urgency: DueUrgency | null = classifyDueUrgency(dueAt ?? null, {
    skip: urgencySkip,
  })
  const rowTone = dueUrgencyRowClass(urgency)
  const titleTone = dueUrgencyTitleClass(urgency)
  const metaTone = dueUrgencyMetaClass(urgency)
  const band = dueUrgencyLabel(urgency)

  const body = (
    <div className="flex min-w-0 flex-1 items-start justify-between gap-3">
      <div className="min-w-0">
        <div className={`font-medium ${titleTone}`}>{headline}</div>
        {party ? <div className={`mt-0.5 text-xs ${metaTone}`}>{party}</div> : null}
        <div className={`mt-0.5 text-xs ${metaTone}`}>
          {refLine}
          {band ? ` · ${band}` : ''}
        </div>
        {metaExtra ? <div className={`mt-0.5 text-xs ${metaTone}`}>{metaExtra}</div> : null}
      </div>
      {trailing ? <div className="shrink-0 text-right">{trailing}</div> : null}
    </div>
  )

  const shell = `block px-4 py-3 text-sm ${rowTone} ${
    urgency === 'overdue' ? 'hover:bg-zinc-800' : urgency ? '' : 'hover:bg-zinc-50'
  } ${className}`.trim()

  if (href) {
    return (
      <Link href={href} className={shell}>
        {body}
      </Link>
    )
  }

  return (
    <div className={shell} data-project-id={id}>
      {body}
    </div>
  )
}
