import { Prisma, type AuditAction } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import {
  resolveScope,
  serializeEvent,
  assertCanSetPublic,
  buildCopyPayload,
  buildEventListWhere,
  type EventDTO,
  type EventRecord,
} from '@/lib/visibility'

/** イベント取得時に必ず付ける include。可視性判定に groupShares が要る。 */
export const eventInclude = {
  owner: { select: { id: true, displayName: true } },
  groupShares: { include: { group: { select: { id: true, name: true, slug: true } } } },
} satisfies Prisma.EventInclude

export interface Actor {
  id: string
  groupIds: string[]
}

export class NotFoundError extends Error {
  constructor() {
    super('イベントが見つかりません')
    this.name = 'NotFoundError'
  }
}

export class ForbiddenError extends Error {
  constructor(message = 'この操作を行う権限がありません') {
    super(message)
    this.name = 'ForbiddenError'
  }
}

export class ValidationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ValidationError'
  }
}

async function audit(
  eventId: string,
  actorId: string,
  action: AuditAction,
  detail?: string,
): Promise<void> {
  await prisma.eventAuditLog.create({ data: { eventId, actorId, action, detail } })
}

// ---------------------------------------------------------------------------
// 取得
// ---------------------------------------------------------------------------

/**
 * 「自分のカレンダー」に載るイベントの where 句。
 *   - 自分が作ったイベント
 *   - 自分が所属するグループに共有されたイベント
 *   - 自分が参照インポート（購読）したイベント
 *
 * 可視性の where と AND で結合するので、購読後に元イベントが非公開へ戻された
 * 場合は自動的にカレンダーから消える。
 */
export function buildCalendarWhere(actor: Actor): Prisma.EventWhereInput {
  const sources: Prisma.EventWhereInput[] = [
    { ownerId: actor.id },
    { subscriptions: { some: { userId: actor.id } } },
  ]
  if (actor.groupIds.length > 0) {
    sources.push({ groupShares: { some: { groupId: { in: actor.groupIds } } } })
  }

  return {
    AND: [
      buildEventListWhere(actor.id, actor.groupIds) as Prisma.EventWhereInput,
      { OR: sources },
    ],
  }
}

export interface CalendarEntry {
  event: EventDTO
  /** 自分が作ったイベントか。false なら共有／インポートされたもの。 */
  isOwn: boolean
  /** 参照インポート（購読）で表示されているか。 */
  isSubscribed: boolean
}

/** カレンダー表示用に、期間で絞ってイベントを取得する。 */
export async function listCalendarEvents(
  actor: Actor,
  range: { from: Date; to: Date },
): Promise<CalendarEntry[]> {
  const rows = await prisma.event.findMany({
    where: {
      AND: [buildCalendarWhere(actor), { startAt: { lt: range.to } }, { endAt: { gt: range.from } }],
    },
    include: { ...eventInclude, subscriptions: { where: { userId: actor.id }, select: { id: true } } },
    orderBy: { startAt: 'asc' },
  })

  return rows.flatMap((row) => {
    const scope = resolveScope(row as EventRecord, actor.id, actor.groupIds)
    if (!scope) return []
    return [
      {
        event: serializeEvent(row as EventRecord, scope),
        isOwn: row.ownerId === actor.id,
        isSubscribed: row.subscriptions.length > 0,
      },
    ]
  })
}

/** 1件取得。閲覧できない場合は NotFoundError（403 は存在を漏らすため使わない）。 */
export async function getEventForViewer(
  eventId: string,
  actor: Actor | null,
): Promise<EventDTO> {
  const row = await prisma.event.findUnique({ where: { id: eventId }, include: eventInclude })
  if (!row) throw new NotFoundError()

  const scope = resolveScope(row as EventRecord, actor?.id ?? null, actor?.groupIds ?? [])
  if (!scope) throw new NotFoundError()

  return serializeEvent(row as EventRecord, scope)
}

/** 編集用に自分のイベントを取得する。他人のイベントなら NotFoundError。 */
async function getOwnEventOrThrow(eventId: string, actorId: string) {
  const row = await prisma.event.findUnique({ where: { id: eventId }, include: eventInclude })
  if (!row || row.deletedAt || row.ownerId !== actorId) throw new NotFoundError()
  return row
}

// ---------------------------------------------------------------------------
// 作成・更新・削除
// ---------------------------------------------------------------------------

export interface EventInput {
  publicTitle: string
  publicDescription?: string | null
  publicLocation?: string | null
  groupNote?: string | null
  groupLocation?: string | null
  privateMemo?: string | null
  startAt: Date
  endAt: Date
  allDay?: boolean
  timeZone?: string
  /** 共有先グループ。自分が所属していないグループを指定するとエラー。 */
  groupIds?: string[]
}

function validate(input: EventInput): void {
  if (!input.publicTitle.trim()) throw new ValidationError('イベント名を入力してください')
  if (input.endAt < input.startAt) {
    throw new ValidationError('終了日時は開始日時より後にしてください')
  }
}

async function assertMemberOfAll(actor: Actor, groupIds: string[]): Promise<void> {
  const unknown = groupIds.filter((g) => !actor.groupIds.includes(g))
  if (unknown.length > 0) {
    throw new ForbiddenError('所属していないグループには共有できません')
  }
}

/**
 * イベントを作成する。
 * 一般公開は絶対にここでは行わない（必ずロックONで作られる）。
 */
export async function createEvent(actor: Actor, input: EventInput): Promise<EventDTO> {
  validate(input)
  const groupIds = input.groupIds ?? []
  await assertMemberOfAll(actor, groupIds)

  const created = await prisma.event.create({
    data: {
      ownerId: actor.id,
      publicTitle: input.publicTitle.trim(),
      publicDescription: input.publicDescription || null,
      publicLocation: input.publicLocation || null,
      groupNote: input.groupNote || null,
      groupLocation: input.groupLocation || null,
      privateMemo: input.privateMemo || null,
      startAt: input.startAt,
      endAt: input.endAt,
      allDay: input.allDay ?? false,
      timeZone: input.timeZone ?? 'Asia/Tokyo',
      isPublic: false,
      publicLockEnabled: true,
      groupShares: { create: groupIds.map((groupId) => ({ groupId })) },
    },
    include: eventInclude,
  })

  await audit(created.id, actor.id, 'CREATE')
  if (groupIds.length > 0) {
    await audit(created.id, actor.id, 'GROUP_SHARE_ADD', groupIds.join(','))
  }

  return serializeEvent(created as EventRecord, 'OWNER')
}

/**
 * イベントを更新する。共有先グループの差し替えもここで行う。
 * isPublic / publicLockEnabled はこの関数では変更できない（専用関数を通す）。
 */
export async function updateEvent(
  actor: Actor,
  eventId: string,
  input: EventInput,
): Promise<EventDTO> {
  validate(input)
  const existing = await getOwnEventOrThrow(eventId, actor.id)

  const nextGroupIds = input.groupIds ?? []
  await assertMemberOfAll(actor, nextGroupIds)

  const prevGroupIds = existing.groupShares.map((s) => s.groupId)
  const added = nextGroupIds.filter((g) => !prevGroupIds.includes(g))
  const removed = prevGroupIds.filter((g) => !nextGroupIds.includes(g))

  const updated = await prisma.$transaction(async (tx) => {
    if (removed.length > 0) {
      await tx.eventGroupShare.deleteMany({ where: { eventId, groupId: { in: removed } } })
    }
    if (added.length > 0) {
      await tx.eventGroupShare.createMany({
        data: added.map((groupId) => ({ eventId, groupId })),
      })
    }
    return tx.event.update({
      where: { id: eventId },
      data: {
        publicTitle: input.publicTitle.trim(),
        publicDescription: input.publicDescription || null,
        publicLocation: input.publicLocation || null,
        groupNote: input.groupNote || null,
        groupLocation: input.groupLocation || null,
        privateMemo: input.privateMemo || null,
        startAt: input.startAt,
        endAt: input.endAt,
        allDay: input.allDay ?? false,
        timeZone: input.timeZone ?? 'Asia/Tokyo',
      },
      include: eventInclude,
    })
  })

  await audit(eventId, actor.id, 'UPDATE')
  if (added.length > 0) await audit(eventId, actor.id, 'GROUP_SHARE_ADD', added.join(','))
  if (removed.length > 0) await audit(eventId, actor.id, 'GROUP_SHARE_REMOVE', removed.join(','))

  return serializeEvent(updated as EventRecord, 'OWNER')
}

export async function deleteEvent(actor: Actor, eventId: string): Promise<void> {
  await getOwnEventOrThrow(eventId, actor.id)
  await prisma.event.update({ where: { id: eventId }, data: { deletedAt: new Date() } })
  await audit(eventId, actor.id, 'DELETE')
}

// ---------------------------------------------------------------------------
// 一般公開まわり
// ---------------------------------------------------------------------------

/**
 * 一般公開禁止フラグを切り替える。
 *
 * **この関数は Web UI にログインした本人からのみ呼ぶこと。**
 * API トークン / MCP からは呼べないようにルーティング側で遮断している
 * （誤公開防止の要をエージェント経由で迂回されないため）。
 */
export async function setPublicLock(
  actor: Actor,
  eventId: string,
  locked: boolean,
): Promise<EventDTO> {
  const existing = await getOwnEventOrThrow(eventId, actor.id)

  // 再ロックするときは一般公開も同時に取り下げる
  const unpublish = locked && existing.isPublic

  const updated = await prisma.event.update({
    where: { id: eventId },
    data: {
      publicLockEnabled: locked,
      publicUnlockedAt: locked ? null : new Date(),
      ...(unpublish ? { isPublic: false, publishedAt: null } : {}),
    },
    include: eventInclude,
  })

  await audit(eventId, actor.id, locked ? 'PUBLIC_RELOCK' : 'PUBLIC_UNLOCK')
  if (unpublish) await audit(eventId, actor.id, 'UNPUBLISH_PUBLIC', '再ロックに伴う自動取り下げ')

  return serializeEvent(updated as EventRecord, 'OWNER')
}

/** 一般公開を ON / OFF する。ロック中は PublicLockedError。 */
export async function setPublic(
  actor: Actor,
  eventId: string,
  isPublic: boolean,
): Promise<EventDTO> {
  const existing = await getOwnEventOrThrow(eventId, actor.id)

  if (isPublic) assertCanSetPublic(existing)

  const updated = await prisma.event.update({
    where: { id: eventId },
    data: { isPublic, publishedAt: isPublic ? new Date() : null },
    include: eventInclude,
  })

  await audit(eventId, actor.id, isPublic ? 'PUBLISH_PUBLIC' : 'UNPUBLISH_PUBLIC')

  return serializeEvent(updated as EventRecord, 'OWNER')
}

// ---------------------------------------------------------------------------
// インポート
// ---------------------------------------------------------------------------

/**
 * コピーして自分のイベントとして作成する。
 * 引き継ぐのは公開欄と日時だけ。グループ欄・非公開欄は引き継がない。
 */
export async function copyEvent(actor: Actor, sourceId: string): Promise<EventDTO> {
  const source = await prisma.event.findUnique({ where: { id: sourceId }, include: eventInclude })
  if (!source) throw new NotFoundError()

  // 閲覧できないイベントはコピーもできない
  const scope = resolveScope(source as EventRecord, actor.id, actor.groupIds)
  if (!scope) throw new NotFoundError()

  const created = await prisma.event.create({
    data: buildCopyPayload(source as EventRecord, actor.id),
    include: eventInclude,
  })

  await audit(created.id, actor.id, 'COPY_FROM', sourceId)
  await audit(sourceId, actor.id, 'COPIED_BY')

  return serializeEvent(created as EventRecord, 'OWNER')
}

/** 参照インポート（購読）。元イベントに追従し、編集はできない。 */
export async function subscribeEvent(actor: Actor, eventId: string): Promise<void> {
  const row = await prisma.event.findUnique({ where: { id: eventId }, include: eventInclude })
  if (!row) throw new NotFoundError()

  const scope = resolveScope(row as EventRecord, actor.id, actor.groupIds)
  if (!scope) throw new NotFoundError()
  if (scope === 'OWNER') throw new ValidationError('自分のイベントは既にカレンダーにあります')

  await prisma.eventSubscription.upsert({
    where: { userId_eventId: { userId: actor.id, eventId } },
    create: { userId: actor.id, eventId },
    update: {},
  })
}

export async function unsubscribeEvent(actor: Actor, eventId: string): Promise<void> {
  await prisma.eventSubscription.deleteMany({ where: { userId: actor.id, eventId } })
}

// ---------------------------------------------------------------------------
// 一般公開イベントの探索
// ---------------------------------------------------------------------------

export async function listPublicEvents(options: {
  query?: string
  from?: Date
  groupSlug?: string
  take?: number
}): Promise<EventDTO[]> {
  const where: Prisma.EventWhereInput = {
    deletedAt: null,
    isPublic: true,
    startAt: { gte: options.from ?? new Date() },
  }

  if (options.query) {
    where.OR = [
      { publicTitle: { contains: options.query, mode: 'insensitive' } },
      { publicDescription: { contains: options.query, mode: 'insensitive' } },
      { publicLocation: { contains: options.query, mode: 'insensitive' } },
    ]
  }

  if (options.groupSlug) {
    where.groupShares = { some: { group: { slug: options.groupSlug } } }
  }

  const rows = await prisma.event.findMany({
    where,
    include: eventInclude,
    orderBy: { startAt: 'asc' },
    take: options.take ?? 100,
  })

  // 公開ページなので必ず PUBLIC スコープで出す（閲覧者が誰であっても）
  return rows.map((row) => serializeEvent(row as EventRecord, 'PUBLIC'))
}

export async function getEventAuditLog(actor: Actor, eventId: string) {
  await getOwnEventOrThrow(eventId, actor.id)
  return prisma.eventAuditLog.findMany({
    where: { eventId },
    include: { actor: { select: { displayName: true } } },
    orderBy: { createdAt: 'desc' },
    take: 50,
  })
}
