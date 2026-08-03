import Link from 'next/link'
import { WEEKDAY_LABELS, toAnchorParam, type DayCell } from '@/lib/calendar'
import { EventChip } from './EventChip'

const MAX_CHIPS = 3

export function MonthGrid({ weeks }: { weeks: DayCell[][] }) {
  return (
    <div className="overflow-x-auto">
      <div className="min-w-[700px] overflow-hidden rounded-lg border border-stone-200 bg-white">
        <div className="grid grid-cols-7 border-b border-stone-200 bg-stone-50">
          {WEEKDAY_LABELS.map((w, i) => (
            <div
              key={w}
              className={`px-2 py-1 text-center text-xs font-medium ${
                i === 0 ? 'text-red-600' : i === 6 ? 'text-blue-600' : 'text-stone-600'
              }`}
            >
              {w}
            </div>
          ))}
        </div>
        {weeks.map((week, wi) => (
          <div key={wi} className="grid grid-cols-7 border-b border-stone-200 last:border-b-0">
            {week.map((cell) => (
              <div
                key={cell.key}
                className={`min-h-[110px] border-r border-stone-200 p-1 last:border-r-0 ${
                  cell.isCurrentMonth ? '' : 'bg-stone-50 text-stone-400'
                }`}
              >
                <Link
                  href={`/calendar?view=day&date=${toAnchorParam(cell.date)}`}
                  className={`mb-1 inline-block rounded px-1 text-xs hover:bg-stone-200 ${
                    cell.isToday ? 'bg-stone-800 font-bold text-white' : ''
                  } ${
                    !cell.isToday && cell.weekday === 0
                      ? 'text-red-600'
                      : !cell.isToday && cell.weekday === 6
                        ? 'text-blue-600'
                        : ''
                  }`}
                >
                  {cell.dayOfMonth}
                </Link>
                <div className="space-y-0.5">
                  {cell.items.slice(0, MAX_CHIPS).map((item) => (
                    <EventChip key={item.id} item={item} />
                  ))}
                  {cell.items.length > MAX_CHIPS && (
                    <Link
                      href={`/calendar?view=day&date=${toAnchorParam(cell.date)}`}
                      className="block px-1 text-[10px] text-stone-500 hover:underline"
                    >
                      ほか {cell.items.length - MAX_CHIPS} 件
                    </Link>
                  )}
                </div>
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}
