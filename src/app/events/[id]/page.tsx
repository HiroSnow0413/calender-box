import Link from 'next/link'
import { notFound } from 'next/navigation'
import { prisma } from '@/lib/prisma'
import { getViewer } from '@/lib/session'
import { eventInclude, getEventAuditLog } from '@/lib/events'
import {
  resolveScope,
  serializeEvent,
  needsRepublishWarning,
  visibilityLabel,
  type EventRecord,
} from '@/lib/visibility'
import { fmtEventPeriod, fmtDateTime } from '@/lib/calendar'
import { VisibilityBadge } from '@/components/VisibilityBadge'
import { PublishControls } from '@/components/PublishControls'
import { copyEventAction, deleteEventAction, subscribeAction, unsubscribeAction } from '../actions'

export const dynamic = 'force-dynamic'

const AUDIT_TEXT: Record<string, string> = {
  CREATE: 'イベントを作成',
  UPDATE: '内容を更新',
  DELETE: '削除',
  GROUP_SHARE_ADD: 'グループへの共有を追加',
  GROUP_SHARE_REMOVE: 'グループへの共有を解除',
  PUBLIC_UNLOCK: '🔓 一般公開のロックを解除',
  PUBLIC_RELOCK: '🔒 一般公開のロックを再設定',
  PUBLISH_PUBLIC: '🌐 一般公開を開始',
  UNPUBLISH_PUBLIC: '一般公開を取り下げ',
  COPY_FROM: '他の予定からコピーして作成',
  COPIED_BY: '他のユーザーがこの予定をコピー',
}

interface PageProps {
  params: Promise<{ id: string }>
  searchParams: Promise<{ copied?: string }>
}

export default async function EventDetailPage({ params, searchParams }: PageProps) {
  const { id } = await params
  const { copied } = await searchParams
  const viewer = await getViewer()

  const row = await prisma.event.findUnique({
    where: { id },
    include: {
      ...eventInclude,
      subscriptions: viewer ? { where: { userId: viewer.id }, select: { id: true } } : false,
    },
  })
  if (!row) notFound()

  const scope = resolveScope(row as EventRecord, viewer?.id ?? null, viewer?.groupIds ?? [])
  if (!scope) notFound()

  const event = serializeEvent(row as EventRecord, scope)
  const period = fmtEventPeriod(new Date(event.startAt), new Date(event.endAt), event.allDay)
  const isSubscribed = Array.isArray(row.subscriptions) && row.subscriptions.length > 0
  const auditLog = scope === 'OWNER' && viewer
    ? await getEventAuditLog({ id: viewer.id, groupIds: viewer.groupIds }, id)
    : []

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      {copied && (
        <p className="rounded border border-green-300 bg-green-50 px-3 py-2 text-sm text-green-800">
          コピーしました。公開欄の内容だけを引き継いでいます（グループ限定の情報は含まれません）。この予定は
          <strong>「自分のみ・ロックON」</strong>の状態です。
        </p>
      )}

      <div className="flex flex-wrap items-start gap-3">
        <div className="flex-1">
          <div className="mb-1 flex flex-wrap items-center gap-2">
            <VisibilityBadge
              label={visibilityLabel({
                isPublic: event.isPublic,
                groupShares:
                  event.scope === 'PUBLIC' ? [] : event.sharedGroups.map((g) => ({ groupId: g.id })),
              })}
            />
            {scope !== 'OWNER' && (
              <span className="text-xs text-stone-500">
                {event.ownerName ?? '他のユーザー'} さんの予定
              </span>
            )}
            {isSubscribed && (
              <span className="rounded border border-dashed border-stone-400 px-1 text-xs text-stone-600">
                参照インポート中
              </span>
            )}
          </div>
          <h1 className="text-2xl font-bold">{event.publicTitle}</h1>
          <p className="mt-1 text-stone-600">{period}</p>
        </div>

        {scope === 'OWNER' && (
          <div className="flex gap-2">
            <Link href={`/events/${id}/edit`} className="btn-secondary">
              編集
            </Link>
            <form action={deleteEventAction}>
              <input type="hidden" name="eventId" value={id} />
              <button type="submit" className="btn-danger">
                削除
              </button>
            </form>
          </div>
        )}
      </div>

      {event.source && (
        <p className="rounded border border-stone-200 bg-white px-3 py-2 text-xs text-stone-600">
          📋 {event.source.ownerName ?? '他のユーザー'} さんの予定からコピーして作成されました
          {!event.source.wasPublic && '（コピー元は一般公開されていませんでした）'}
        </p>
      )}

      {/* --------- 🌐 公開欄 --------- */}
      <section className="scope-section scope-section--public">
        <h2 className="mb-2 font-semibold text-orange-900">🌐 公開欄</h2>
        <dl className="space-y-2 text-sm">
          {event.publicLocation && (
            <div>
              <dt className="text-xs text-orange-700">会場・場所</dt>
              <dd className="text-orange-900">📍 {event.publicLocation}</dd>
            </div>
          )}
          {event.publicDescription && (
            <div>
              <dt className="text-xs text-orange-700">説明</dt>
              <dd className="whitespace-pre-wrap text-orange-900">{event.publicDescription}</dd>
            </div>
          )}
          {!event.publicLocation && !event.publicDescription && (
            <p className="text-orange-800">（記載なし）</p>
          )}
        </dl>
      </section>

      {/* --------- 👥 グループ欄（GROUP / OWNER のみ） --------- */}
      {event.scope !== 'PUBLIC' && (
        <section className="scope-section scope-section--group">
          <div className="mb-2 flex items-baseline gap-2">
            <h2 className="font-semibold text-blue-900">👥 グループ欄</h2>
            <span className="text-xs text-blue-800">
              {event.sharedGroups.length > 0
                ? `${event.sharedGroups.map((g) => g.name).join('、')} のメンバーのみ`
                : '共有先なし'}
            </span>
          </div>
          <dl className="space-y-2 text-sm">
            {event.groupLocation && (
              <div>
                <dt className="text-xs text-blue-700">集合場所</dt>
                <dd className="text-blue-900">{event.groupLocation}</dd>
              </div>
            )}
            {event.groupNote && (
              <div>
                <dt className="text-xs text-blue-700">連絡事項</dt>
                <dd className="whitespace-pre-wrap text-blue-900">{event.groupNote}</dd>
              </div>
            )}
            {!event.groupLocation && !event.groupNote && (
              <p className="text-blue-800">（記載なし）</p>
            )}
          </dl>
        </section>
      )}

      {/* --------- 🔒 非公開欄（OWNER のみ） --------- */}
      {event.scope === 'OWNER' && (
        <section className="scope-section scope-section--private">
          <h2 className="mb-2 font-semibold text-stone-800">🔒 非公開欄</h2>
          <p className="whitespace-pre-wrap text-sm text-stone-700">
            {event.privateMemo || '（記載なし）'}
          </p>
        </section>
      )}

      {/* --------- 公開操作（OWNER のみ） --------- */}
      {event.scope === 'OWNER' && (
        <PublishControls
          eventId={id}
          publicLockEnabled={event.publicLockEnabled}
          isPublic={event.isPublic}
          sharedGroupNames={event.sharedGroups.map((g) => g.name)}
          preview={{
            publicTitle: event.publicTitle,
            publicDescription: event.publicDescription,
            publicLocation: event.publicLocation,
            period,
            ownerName: event.ownerName,
          }}
          republishWarning={
            needsRepublishWarning({
              sourceEventId: event.sourceEventId,
              sourceWasPublic: event.source?.wasPublic ?? null,
            })
              ? { sourceOwnerName: event.source?.ownerName ?? null }
              : null
          }
        />
      )}

      {/* --------- 取り込み（他人のイベント） --------- */}
      {viewer && scope !== 'OWNER' && (
        <section className="rounded-lg border border-stone-200 bg-white p-4">
          <h2 className="mb-1 font-semibold">自分のカレンダーに取り込む</h2>
          <p className="mb-3 text-xs text-stone-600">
            <strong>参照</strong>は元の予定に追従します（編集不可・元が非公開になると消えます）。
            <strong>コピー</strong>は公開欄だけを引き継いだ自分の予定を新しく作ります。
          </p>
          <div className="flex flex-wrap gap-2">
            {isSubscribed ? (
              <form action={unsubscribeAction}>
                <input type="hidden" name="eventId" value={id} />
                <button type="submit" className="btn-secondary">
                  参照をやめる
                </button>
              </form>
            ) : (
              <form action={subscribeAction}>
                <input type="hidden" name="eventId" value={id} />
                <button type="submit" className="btn-primary">
                  🔗 参照して取り込む
                </button>
              </form>
            )}
            <form action={copyEventAction}>
              <input type="hidden" name="eventId" value={id} />
              <button type="submit" className="btn-secondary">
                📋 コピーして作成
              </button>
            </form>
          </div>
        </section>
      )}

      {!viewer && (
        <p className="rounded border border-stone-200 bg-white px-3 py-2 text-sm text-stone-600">
          <Link href="/login" className="underline">
            ログイン
          </Link>
          すると、この予定を自分のカレンダーに取り込めます。
        </p>
      )}

      {/* --------- 監査ログ（OWNER のみ） --------- */}
      {auditLog.length > 0 && (
        <section className="rounded-lg border border-stone-200 bg-white p-4">
          <h2 className="mb-2 font-semibold">公開範囲の変更履歴</h2>
          <ul className="space-y-1 text-xs text-stone-600">
            {auditLog.map((log) => (
              <li key={log.id} className="flex gap-2">
                <span className="w-40 shrink-0 tabular-nums">{fmtDateTime(log.createdAt)}</span>
                <span>{AUDIT_TEXT[log.action] ?? log.action}</span>
                <span className="text-stone-400">{log.actor.displayName}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
