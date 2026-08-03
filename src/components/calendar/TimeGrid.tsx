import Link from 'next/link'
import {
  WEEKDAY_LABELS,
  fmtTime,
  toAnchorParam,
  type CalendarItem,
  type DayCell,
} from '@/lib/calendar'
import { LABEL_ACCENT } from '@/components/VisibilityBadge'
import { EventChip } from './EventChip'

const HOUR_PX = 44
const HOURS = Array.from({ length: 24 }, (_, i) => i)

/** 1日の中でのイベントの縦位置（%ではなく px で計算して重なりに強くする）。 */
function position(item: CalendarItem, dayStart: Date) {
  const dayMs = 24 * 60 * 60 * 1000
  const startOffset = Math.max(0, item.startAt.getTime() - dayStart.getTime())
  const endOffset = Math.min(dayMs, item.endAt.getTime() - dayStart.getTime())
  const top = (startOffset / dayMs) * (24 * HOUR_PX)
  const height = Math.max(18, ((endOffset - startOffset) / dayMs) * (24 * HOUR_PX))
  return { top, height }
}

/**
 * 同じ時間帯に重なるイベントを横に並べるため、列を割り当てる。
 * 単純な貪欲法で十分（1日あたりの件数は多くない）。
 */
function assignColumns(items: CalendarItem[]) {
  const columnEnds: number[] = []
  const placed = items.map((item) => {
    let col = columnEnds.findIndex((end) => end <= item.startAt.getTime())
    if (col === -1) {
      col = columnEnds.length
      columnEnds.push(0)
    }
    columnEnds[col] = item.endAt.getTime()
    return { item, col }
  })
  return { placed, columns: Math.max(1, columnEnds.length) }
}

function DayColumn({ cell }: { cell: DayCell }) {
  const timed = cell.items.filter((i) => !i.allDay)
  const { placed, columns } = assignColumns(timed)

  return (
    <div className="relative flex-1 border-r border-stone-200 last:border-r-0">
      {HOURS.map((h) => (
        <div key={h} className="border-b border-stone-100" style={{ height: HOUR_PX }} />
      ))}
      {placed.map(({ item, col }) => {
        const { top, height } = position(item, cell.date)
        return (
          <Link
            key={item.id}
            href={`/events/${item.id}`}
            className={`absolute overflow-hidden rounded border-l-4 bg-white px-1 py-0.5 text-[11px] leading-tight shadow-sm hover:z-10 hover:shadow ${
              LABEL_ACCENT[item.label]
            } ${item.isSubscribed ? 'border border-dashed border-stone-400' : 'border border-stone-200'}`}
            style={{
              top,
              height,
              left: `${(col / columns) * 100}%`,
              width: `${(1 / columns) * 100}%`,
            }}
          >
            <span className="block truncate font-medium">{item.title}</span>
            <span className="block truncate text-stone-500">
              {fmtTime(item.startAt)}–{fmtTime(item.endAt)}
            </span>
          </Link>
        )
      })}
    </div>
  )
}

export function TimeGrid({ cells }: { cells: DayCell[] }) {
  const hasAllDay = cells.some((c) => c.items.some((i) => i.allDay))

  return (
    <div className="overflow-x-auto">
      <div className="min-w-[640px] overflow-hidden rounded-lg border border-stone-200 bg-white">
        {/* 日付ヘッダー */}
        <div className="flex border-b border-stone-200 bg-stone-50">
          <div className="w-12 shrink-0 border-r border-stone-200" />
          {cells.map((cell) => (
            <div key={cell.key} className="flex-1 border-r border-stone-200 py-1 text-center last:border-r-0">
              <div
                className={`text-xs ${
                  cell.weekday === 0 ? 'text-red-600' : cell.weekday === 6 ? 'text-blue-600' : 'text-stone-500'
                }`}
              >
                {WEEKDAY_LABELS[cell.weekday]}
              </div>
              <Link
                href={`/calendar?view=day&date=${toAnchorParam(cell.date)}`}
                className={`inline-block rounded px-2 text-sm hover:bg-stone-200 ${
                  cell.isToday ? 'bg-stone-800 font-bold text-white' : ''
                }`}
              >
                {cell.dayOfMonth}
              </Link>
            </div>
          ))}
        </div>

        {/* 終日イベント行 */}
        {hasAllDay && (
          <div className="flex border-b border-stone-200 bg-stone-50/50">
            <div className="w-12 shrink-0 border-r border-stone-200 py-1 text-center text-[10px] text-stone-500">
              終日
            </div>
            {cells.map((cell) => (
              <div key={cell.key} className="flex-1 space-y-0.5 border-r border-stone-200 p-1 last:border-r-0">
                {cell.items
                  .filter((i) => i.allDay)
                  .map((item) => (
                    <EventChip key={item.id} item={item} showTime={false} />
                  ))}
              </div>
            ))}
          </div>
        )}

        {/* 時間グリッド */}
        <div className="flex max-h-[640px] overflow-y-auto">
          <div className="w-12 shrink-0 border-r border-stone-200">
            {HOURS.map((h) => (
              <div
                key={h}
                className="border-b border-stone-100 pr-1 text-right text-[10px] text-stone-400"
                style={{ height: HOUR_PX }}
              >
                {String(h).padStart(2, '0')}:00
              </div>
            ))}
          </div>
          {cells.map((cell) => (
            <DayColumn key={cell.key} cell={cell} />
          ))}
        </div>
      </div>
    </div>
  )
}
