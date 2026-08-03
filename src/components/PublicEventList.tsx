import Link from 'next/link'
import { fmtEventPeriod } from '@/lib/calendar'
import type { PublicEventDTO } from '@/lib/visibility'
import { copyEventAction, subscribeAction } from '@/app/events/actions'

/**
 * 一般公開イベントの一覧。
 * サーバーが PUBLIC スコープでシリアライズしたデータしか受け取らないので、
 * グループ欄・非公開欄はそもそもこのコンポーネントに届かない。
 */
export function PublicEventList({
  events,
  canImport,
  emptyMessage = '公開中のイベントはありません。',
}: {
  events: PublicEventDTO[]
  canImport: boolean
  emptyMessage?: string
}) {
  if (events.length === 0) {
    return (
      <p className="rounded-lg border border-stone-200 bg-white p-8 text-center text-sm text-stone-500">
        {emptyMessage}
      </p>
    )
  }

  return (
    <ul className="divide-y divide-stone-200 overflow-hidden rounded-lg border border-stone-200 bg-white">
      {events.map((e) => (
        <li key={e.id} className="flex flex-wrap items-start gap-3 p-4">
          <div className="min-w-0 flex-1">
            <Link href={`/events/${e.id}`} className="font-medium hover:underline">
              {e.publicTitle}
            </Link>
            <p className="text-sm text-stone-600">
              {fmtEventPeriod(new Date(e.startAt), new Date(e.endAt), e.allDay)}
            </p>
            {e.publicLocation && <p className="text-sm text-stone-600">📍 {e.publicLocation}</p>}
            {e.publicDescription && (
              <p className="mt-1 line-clamp-2 text-sm text-stone-500">{e.publicDescription}</p>
            )}
            <p className="mt-1 text-xs text-stone-500">
              {e.ownerName ?? '匿名'} さん
              {e.source && ` ・ ${e.source.ownerName ?? '他のユーザー'} さんの予定から作成`}
            </p>
          </div>

          {canImport && (
            <div className="flex shrink-0 gap-2">
              <form action={subscribeAction}>
                <input type="hidden" name="eventId" value={e.id} />
                <button type="submit" className="btn-secondary text-xs">
                  🔗 参照
                </button>
              </form>
              <form action={copyEventAction}>
                <input type="hidden" name="eventId" value={e.id} />
                <button type="submit" className="btn-secondary text-xs">
                  📋 コピー
                </button>
              </form>
            </div>
          )}
        </li>
      ))}
    </ul>
  )
}
