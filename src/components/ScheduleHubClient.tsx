'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { formatHkRange, scheduleKindLabel } from '@/lib/schedule'
import {
  calendarCellsForMonth,
  groupScheduleByHkDay,
  hkMonthRange,
  type ScheduleHubItem,
} from '@/lib/schedule-hub'
import {
  SCHEDULE_STATUS_TAB_LABELS,
  classifyScheduleItemStatus,
  scheduleStatusLabel,
  scheduleTodayStart,
  type ScheduleStatusTab,
} from '@/lib/schedule-tabs'
import {
  classifyDueUrgency,
  dueUrgencyLabel,
  dueUrgencyMetaClass,
  dueUrgencyRowClass,
  dueUrgencyTitleClass,
} from '@/lib/due-urgency'

type Props = {
  items: Array<
    Omit<ScheduleHubItem, 'startsAt' | 'endsAt' | 'completedAt'> & {
      startsAt: string
      endsAt: string | null
      completedAt: string | null
      attachmentCount: number
    }
  >
  mode: 'month' | 'range' | 'ahead'
  view: 'list' | 'calendar'
  status: ScheduleStatusTab
  label: string
  year: number
  month: number
  monthParam: string
  fromParam: string
  toParam: string
  monthsAhead: number
  printListHref: string
  printCalendarHref: string
}

const inputClass =
  'rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900'

export default function ScheduleHubClient({
  items: rawItems,
  mode,
  view,
  status,
  label,
  year,
  month,
  monthParam,
  fromParam,
  toParam,
  monthsAhead,
  printListHref,
  printCalendarHref,
}: Props) {
  const router = useRouter()
  const [selectedDay, setSelectedDay] = useState<string | null>(null)
  const todayStart = useMemo(() => scheduleTodayStart(), [])

  const items = useMemo(
    () =>
      rawItems.map((item) => ({
        ...item,
        startsAt: new Date(item.startsAt),
        endsAt: item.endsAt ? new Date(item.endsAt) : null,
        completedAt: item.completedAt ? new Date(item.completedAt) : null,
        statusKey: classifyScheduleItemStatus(
          {
            completedAt: item.completedAt,
            startsAt: item.startsAt,
            endsAt: item.endsAt,
          },
          todayStart
        ),
        urgency: classifyDueUrgency(item.endsAt || item.startsAt, {
          skip: Boolean(item.completedAt),
        }),
      })),
    [rawItems, todayStart]
  )

  const byDay = useMemo(() => {
    const monthRange = hkMonthRange(year, month)
    return groupScheduleByHkDay(items, monthRange)
  }, [items, year, month])

  const cells = useMemo(() => calendarCellsForMonth(year, month), [year, month])

  function applyFilters(form: HTMLFormElement) {
    const fd = new FormData(form)
    const nextMode = String(fd.get('mode') || 'month')
    const nextView = String(fd.get('view') || view)
    const q = new URLSearchParams()
    q.set('view', nextView)
    q.set('mode', nextMode)
    if (nextMode === 'month') q.set('month', String(fd.get('month') || monthParam))
    if (nextMode === 'range') {
      q.set('from', String(fd.get('from') || fromParam))
      q.set('to', String(fd.get('to') || toParam))
    }
    if (nextMode === 'ahead') q.set('months', String(fd.get('months') || monthsAhead))
    if (status !== 'open') q.set('status', status)
    router.push(`/schedule?${q.toString()}`)
  }

  const dayItems = selectedDay ? byDay.get(selectedDay) || [] : []

  return (
    <div className="space-y-4">
      <form
        className="space-y-3 rounded-2xl border border-zinc-200 bg-white p-4"
        onSubmit={(e) => {
          e.preventDefault()
          applyFilters(e.currentTarget)
        }}
      >
        <div className="flex flex-wrap gap-2">
          <label className="text-sm">
            <span className="mb-1 block text-xs text-zinc-500">檢視</span>
            <select name="view" defaultValue={view} className={inputClass}>
              <option value="list">列表</option>
              <option value="calendar">月曆</option>
            </select>
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-xs text-zinc-500">範圍</span>
            <select name="mode" defaultValue={mode} className={inputClass}>
              <option value="month">按月</option>
              <option value="range">自訂期間</option>
              <option value="ahead">今日起未來 N 月</option>
            </select>
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-xs text-zinc-500">月份</span>
            <input type="month" name="month" defaultValue={monthParam} className={inputClass} />
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-xs text-zinc-500">由</span>
            <input type="date" name="from" defaultValue={fromParam} className={inputClass} />
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-xs text-zinc-500">至</span>
            <input type="date" name="to" defaultValue={toParam} className={inputClass} />
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-xs text-zinc-500">未來月數</span>
            <input
              type="number"
              name="months"
              min={1}
              max={24}
              defaultValue={monthsAhead}
              className={`${inputClass} w-24`}
            />
          </label>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="submit"
            className="rounded-xl bg-zinc-900 px-4 py-2 text-sm font-semibold text-white"
          >
            套用
          </button>
          <a
            href={printListHref}
            target="_blank"
            rel="noreferrer"
            className="rounded-xl bg-zinc-100 px-4 py-2 text-sm font-semibold text-zinc-800"
          >
            列表 PDF
          </a>
          <a
            href={printCalendarHref}
            target="_blank"
            rel="noreferrer"
            className="rounded-xl bg-zinc-100 px-4 py-2 text-sm font-semibold text-zinc-800"
          >
            月曆 PDF
          </a>
        </div>
        <p className="text-xs text-zinc-500">
          目前：{label} · {SCHEDULE_STATUS_TAB_LABELS[status]} · 共 {items.length} 項 ·
          提醒可接 WhatsApp／Resend（渠道已預留）
        </p>
      </form>

      {view === 'list' ? (
        <section className="rounded-2xl border border-zinc-200 bg-white p-4">
          <h2 className="text-sm font-semibold text-zinc-900">
            工作列表 · {SCHEDULE_STATUS_TAB_LABELS[status]}
          </h2>
          {items.length === 0 ? (
            <p className="mt-3 text-sm text-zinc-500">
              此範圍沒有「{SCHEDULE_STATUS_TAB_LABELS[status]}」工作排程。
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-zinc-100 overflow-hidden rounded-xl">
              {items.map((item) => {
                const rowTone = dueUrgencyRowClass(item.urgency)
                const titleTone = dueUrgencyTitleClass(item.urgency)
                const metaTone = dueUrgencyMetaClass(item.urgency)
                const band = dueUrgencyLabel(item.urgency)
                return (
                  <li key={item.id} className={`px-3 py-3 ${rowTone}`.trim()}>
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div
                          className={`text-xs font-semibold ${
                            item.urgency ? metaTone : 'text-zinc-500'
                          }`}
                        >
                          {scheduleKindLabel(item.kind)}
                          {' · '}
                          <span
                            className={
                              item.urgency
                                ? titleTone
                                : item.statusKey === 'overdue'
                                  ? 'text-red-700'
                                  : item.statusKey === 'completed'
                                    ? 'text-emerald-700'
                                    : 'text-zinc-700'
                            }
                          >
                            {scheduleStatusLabel(item.statusKey)}
                          </span>
                          {band ? ` · ${band}` : ''}
                          {item.attachmentCount > 0 ? ` · 附件 ${item.attachmentCount}` : ''}
                        </div>
                        <div className={`font-medium ${titleTone}`}>{item.title}</div>
                        <div className={`mt-1 text-sm ${item.urgency ? metaTone : 'text-zinc-600'}`}>
                          {formatHkRange(item.startsAt, item.endsAt)}
                        </div>
                        {item.location ? (
                          <div
                            className={`text-sm ${item.urgency ? metaTone : 'text-zinc-600'}`}
                          >
                            地點：{item.location}
                          </div>
                        ) : null}
                        {item.project ? (
                          <Link
                            href={`/projects/${item.project.id}`}
                            className={`mt-1 inline-block text-sm font-medium underline ${
                              item.urgency === 'overdue' ? 'text-white' : titleTone
                            }`}
                          >
                            {item.project.code} · {item.project.title}
                          </Link>
                        ) : (
                          <div
                            className={`mt-1 text-sm ${item.urgency ? metaTone : 'text-zinc-400'}`}
                          >
                            （未掛項目）
                          </div>
                        )}
                      </div>
                      <Link
                        href={`/schedule/items/${item.id}/print`}
                        className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
                          item.urgency === 'overdue'
                            ? 'bg-white text-zinc-900'
                            : 'bg-zinc-900 text-white'
                        }`}
                      >
                        生成 PDF
                      </Link>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      ) : (
        <section className="space-y-3">
          <div className="rounded-2xl border border-zinc-200 bg-white p-3 sm:p-4">
            <h2 className="text-sm font-semibold text-zinc-900">
              月曆 · {year}/{String(month).padStart(2, '0')}
            </h2>
            <div className="mt-3 grid grid-cols-7 gap-1 text-center text-[10px] font-semibold text-zinc-500 sm:text-xs">
              {['日', '一', '二', '三', '四', '五', '六'].map((d) => (
                <div key={d} className="py-1">
                  {d}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1">
              {cells.map((cell, idx) => {
                if (!cell.date) {
                  return <div key={`e-${idx}`} className="min-h-16 rounded-lg bg-zinc-50 sm:min-h-20" />
                }
                const dayItemsLocal = byDay.get(cell.date) || []
                const active = selectedDay === cell.date
                return (
                  <button
                    key={cell.date}
                    type="button"
                    onClick={() => setSelectedDay(cell.date)}
                    className={`min-h-16 rounded-lg border p-1 text-left sm:min-h-20 ${
                      active
                        ? 'border-zinc-900 bg-zinc-900 text-white'
                        : 'border-zinc-100 bg-white text-zinc-900'
                    }`}
                  >
                    <div className={`text-xs font-semibold ${active ? 'text-white' : 'text-zinc-700'}`}>
                      {cell.day}
                    </div>
                    <div className="mt-1 space-y-0.5">
                      {dayItemsLocal.slice(0, 3).map((item) => (
                        <div
                          key={item.id}
                          className={`truncate rounded px-0.5 text-[9px] sm:text-[10px] ${
                            active ? 'bg-white/20' : 'bg-violet-50 text-violet-900'
                          }`}
                          title={item.title}
                        >
                          {item.title}
                        </div>
                      ))}
                      {dayItemsLocal.length > 3 ? (
                        <div className={`text-[9px] ${active ? 'text-zinc-200' : 'text-zinc-400'}`}>
                          +{dayItemsLocal.length - 3}
                        </div>
                      ) : null}
                    </div>
                  </button>
                )
              })}
            </div>
          </div>

          <div className="rounded-2xl border border-zinc-200 bg-white p-4">
            <h3 className="text-sm font-semibold text-zinc-900">
              {selectedDay ? `${selectedDay} 當日工作` : '點選日期查看詳情'}
            </h3>
            {!selectedDay ? (
              <p className="mt-2 text-sm text-zinc-500">月曆上有色塊的日子表示有排程。</p>
            ) : dayItems.length === 0 ? (
              <p className="mt-2 text-sm text-zinc-500">當日無工作。</p>
            ) : (
              <ul className="mt-3 space-y-2">
                {dayItems.map((item) => (
                  <li
                    key={item.id}
                    className="flex flex-wrap items-start justify-between gap-2 rounded-xl bg-zinc-50 px-3 py-2 text-sm"
                  >
                    <div>
                      <div className="font-medium text-zinc-900">
                        {scheduleKindLabel(item.kind)} · {item.title}
                        <span
                          className={`ml-1 text-xs font-semibold ${
                            item.statusKey === 'overdue'
                              ? 'text-red-700'
                              : item.statusKey === 'completed'
                                ? 'text-emerald-700'
                                : 'text-zinc-600'
                          }`}
                        >
                          · {scheduleStatusLabel(item.statusKey)}
                        </span>
                      </div>
                      <div className="text-zinc-600">{formatHkRange(item.startsAt, item.endsAt)}</div>
                      {item.project ? (
                        <Link href={`/projects/${item.project.id}`} className="text-xs underline">
                          {item.project.code}
                        </Link>
                      ) : null}
                    </div>
                    <Link
                      href={`/schedule/items/${item.id}/print`}
                      className="rounded-lg bg-zinc-900 px-2 py-1 text-xs font-semibold text-white"
                    >
                      生成 PDF
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      )}
    </div>
  )
}
