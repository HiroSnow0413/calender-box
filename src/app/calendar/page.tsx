import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getViewer } from '@/lib/session'
import { listCalendarEvents } from '@/lib/events'
import {
  VIEW_LABELS,
  buildAgendaDays,
  buildDayCells,
  buildMonthWeeks,
  parseAnchor,
  parseView,
  periodTitle,
  shiftAnchor,
  toAnchorParam,
  todayKey,
  toCalendarItem,
  viewRange,
  type CalendarView,
} from '@/lib/calendar'
import { MonthGrid } from '@/components/calendar/MonthGrid'
import { TimeGrid } from '@/components/calendar/TimeGrid'
import { AgendaList } from '@/components/calendar/AgendaList'

export const dynamic = 'force-dynamic'

interface PageProps {
  searchParams: Promise<{ view?: string; date?: string }>
}

function viewHref(view: CalendarView, anchor: Date) {
  return `/calendar?view=${view}&date=${toAnchorParam(anchor)}`
}

export default async function CalendarPage({ searchParams }: PageProps) {
  const viewer = await getViewer()
  if (!viewer) redirect('/login')

  const params = await searchParams
  const view = parseView(params.view)
  const anchor = parseAnchor(params.date)

  const range = viewRange(view, anchor)
  const entries = await listCalendarEvents(
    { id: viewer.id, groupIds: viewer.groupIds },
    range,
  )
  const items = entries.map(toCalendarItem)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-bold">マイカレンダー</h1>
        <Link href="/events/new" className="btn-primary ml-auto">
          ＋ イベントを作成
        </Link>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex overflow-hidden rounded border border-stone-300">
          {(Object.keys(VIEW_LABELS) as CalendarView[]).map((v) => (
            <Link
              key={v}
              href={viewHref(v, anchor)}
              className={`px-3 py-1 text-sm ${
                v === view ? 'bg-stone-800 text-white' : 'bg-white text-stone-700 hover:bg-stone-100'
              }`}
            >
              {VIEW_LABELS[v]}
            </Link>
          ))}
        </div>

        <div className="flex items-center gap-1">
          <Link href={viewHref(view, shiftAnchor(view, anchor, -1))} className="btn-secondary px-2">
            ‹
          </Link>
          <Link href={`/calendar?view=${view}&date=${todayKey()}`} className="btn-secondary">
            今日
          </Link>
          <Link href={viewHref(view, shiftAnchor(view, anchor, 1))} className="btn-secondary px-2">
            ›
          </Link>
        </div>

        <span className="text-sm font-medium text-stone-700">{periodTitle(view, anchor)}</span>

        <span className="ml-auto text-xs text-stone-500">{items.length} 件</span>
      </div>

      {view === 'month' && <MonthGrid weeks={buildMonthWeeks(anchor, items)} />}
      {(view === 'week' || view === 'day') && <TimeGrid cells={buildDayCells(view, anchor, items)} />}
      {view === 'agenda' && <AgendaList days={buildAgendaDays(anchor, items)} />}

      <div className="flex flex-wrap gap-4 rounded border border-stone-200 bg-white px-3 py-2 text-xs text-stone-600">
        <span className="flex items-center gap-1">
          <span className="inline-block h-3 w-1 rounded bg-stone-400" />
          自分のみ
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block h-3 w-1 rounded bg-blue-500" />
          グループ公開
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block h-3 w-1 rounded bg-orange-500" />
          一般公開
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block h-3 w-3 rounded border border-dashed border-stone-400" />
          参照インポート（元の予定に追従）
        </span>
      </div>
    </div>
  )
}
