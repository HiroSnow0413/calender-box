import Link from 'next/link'
import { fmtDate, fmtTime, type DayCell } from '@/lib/calendar'
import { VisibilityBadge } from '@/components/VisibilityBadge'

export function AgendaList({ days }: { days: DayCell[] }) {
  if (days.length === 0) {
    return (
      <p className="rounded-lg border border-stone-200 bg-white p-8 text-center text-sm text-stone-500">
        この期間に予定はありません。
      </p>
    )
  }

  return (
    <div className="divide-y divide-stone-200 overflow-hidden rounded-lg border border-stone-200 bg-white">
      {days.map((day) => (
        <div key={day.key} className="flex gap-4 p-3">
          <div className={`w-32 shrink-0 text-sm ${day.isToday ? 'font-bold' : 'text-stone-600'}`}>
            {fmtDate(day.date)}
            {day.isToday && <span className="ml-1 text-xs text-stone-500">今日</span>}
          </div>
          <ul className="flex-1 space-y-2">
            {day.items.map((item) => (
              <li key={item.id}>
                <Link
                  href={`/events/${item.id}`}
                  className="flex flex-wrap items-center gap-2 rounded px-2 py-1 hover:bg-stone-100"
                >
                  <span className="w-24 shrink-0 text-xs tabular-nums text-stone-500">
                    {item.allDay ? '終日' : `${fmtTime(item.startAt)}–${fmtTime(item.endAt)}`}
                  </span>
                  <span className="font-medium">{item.title}</span>
                  <VisibilityBadge label={item.label} size="sm" />
                  {!item.isOwn && (
                    <span className="text-xs text-stone-500">
                      {item.isSubscribed ? '参照' : '共有'} / {item.ownerName ?? '他のユーザー'}
                    </span>
                  )}
                  {item.location && (
                    <span className="text-xs text-stone-500">📍 {item.location}</span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  )
}
