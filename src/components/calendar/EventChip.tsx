import Link from 'next/link'
import { fmtTime, type CalendarItem } from '@/lib/calendar'
import { LABEL_ACCENT } from '@/components/VisibilityBadge'

/**
 * カレンダー上の 1 イベント。
 * 左の縦線の色で公開範囲、点線枠でインポート（参照）を表す。
 */
export function EventChip({ item, showTime = true }: { item: CalendarItem; showTime?: boolean }) {
  return (
    <Link
      href={`/events/${item.id}`}
      title={`${item.title}${item.isOwn ? '' : ` / ${item.ownerName ?? '他のユーザー'}`}`}
      className={`block truncate rounded-sm border-l-4 px-1 py-0.5 text-[11px] leading-tight hover:bg-stone-200 ${
        LABEL_ACCENT[item.label]
      } ${item.isSubscribed ? 'border border-dashed border-stone-400 bg-white' : 'bg-stone-100'}`}
    >
      {showTime && !item.allDay && <span className="mr-1 text-stone-500">{fmtTime(item.startAt)}</span>}
      {item.allDay && <span className="mr-1 text-stone-500">終日</span>}
      {item.title}
    </Link>
  )
}
