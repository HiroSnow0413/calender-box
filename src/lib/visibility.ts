/**
 * 可視性の唯一のチョークポイント。
 *
 * イベントを閲覧者に返すコードは、必ずこのモジュールの `resolveScope` →
 * `serializeEvent` を経由すること。ここ以外でイベントの生レコードを
 * レスポンスに載せてはいけない。
 *
 * 原則: スコープ外のフィールドは「値を空にする」のではなく
 *       **キーごとオブジェクトに存在させない**。
 *       クライアント側で隠す実装は漏洩するため採らない。
 */

export type Scope = 'OWNER' | 'GROUP' | 'PUBLIC'

/** 可視性判定に必要な最小限の入力。 */
export interface ScopeInput {
  ownerId: string
  isPublic: boolean
  deletedAt?: Date | null
  groupShares?: { groupId: string }[]
}

/** シリアライズ対象のイベント（Prisma の Event + 任意のリレーション）。 */
export interface EventRecord extends ScopeInput {
  id: string
  owner?: { id: string; displayName: string } | null

  publicTitle: string
  publicDescription: string | null
  publicLocation: string | null

  groupNote: string | null
  groupLocation: string | null

  privateMemo: string | null

  startAt: Date
  endAt: Date
  allDay: boolean
  timeZone: string

  publicLockEnabled: boolean
  publicUnlockedAt: Date | null
  publishedAt: Date | null

  sourceEventId: string | null
  sourceOwnerName: string | null
  sourceWasPublic: boolean | null

  createdAt: Date
  updatedAt: Date

  groupShares?: {
    groupId: string
    group?: { id: string; name: string; slug: string } | null
  }[]
}

// ---------------------------------------------------------------------------
// スコープ判定
// ---------------------------------------------------------------------------

/**
 * 閲覧者がこのイベントをどのスコープで見られるかを決める。
 * 見られない場合は null（呼び出し側は 403 ではなく 404 を返すこと。
 * 403 はイベントの存在自体を漏らすため）。
 *
 * 公開範囲は加算的なので、グループメンバーは一般公開されたイベントでも
 * より広い GROUP スコープで閲覧できる（判定順が重要）。
 */
export function resolveScope(
  event: ScopeInput,
  viewerId: string | null,
  viewerGroupIds: readonly string[] = [],
): Scope | null {
  if (event.deletedAt) return null

  if (viewerId && event.ownerId === viewerId) return 'OWNER'

  if (viewerGroupIds.length > 0 && event.groupShares?.length) {
    const allowed = new Set(viewerGroupIds)
    if (event.groupShares.some((s) => allowed.has(s.groupId))) return 'GROUP'
  }

  if (event.isPublic) return 'PUBLIC'

  return null
}

// ---------------------------------------------------------------------------
// スコープ別 DTO
// ---------------------------------------------------------------------------

interface BaseFields {
  id: string
  scope: Scope
  publicTitle: string
  publicDescription: string | null
  publicLocation: string | null
  startAt: string
  endAt: string
  allDay: boolean
  timeZone: string
  isPublic: boolean
  ownerName: string | null
  createdAt: string
  updatedAt: string
  /** コピー元の引用表示。元が非公開だった場合の注意喚起にも使う。 */
  source: { ownerName: string | null; wasPublic: boolean } | null
}

export interface PublicEventDTO extends BaseFields {
  scope: 'PUBLIC'
}

export interface GroupEventDTO extends BaseFields {
  scope: 'GROUP'
  groupNote: string | null
  groupLocation: string | null
  sharedGroups: { id: string; name: string; slug: string }[]
}

export interface OwnerEventDTO extends BaseFields {
  scope: 'OWNER'
  groupNote: string | null
  groupLocation: string | null
  sharedGroups: { id: string; name: string; slug: string }[]
  privateMemo: string | null
  publicLockEnabled: boolean
  publicUnlockedAt: string | null
  publishedAt: string | null
  sourceEventId: string | null
}

export type EventDTO = PublicEventDTO | GroupEventDTO | OwnerEventDTO

function baseFields(event: EventRecord, scope: Scope): BaseFields {
  return {
    id: event.id,
    scope,
    publicTitle: event.publicTitle,
    publicDescription: event.publicDescription,
    publicLocation: event.publicLocation,
    startAt: event.startAt.toISOString(),
    endAt: event.endAt.toISOString(),
    allDay: event.allDay,
    timeZone: event.timeZone,
    isPublic: event.isPublic,
    ownerName: event.owner?.displayName ?? null,
    createdAt: event.createdAt.toISOString(),
    updatedAt: event.updatedAt.toISOString(),
    source: event.sourceEventId
      ? { ownerName: event.sourceOwnerName, wasPublic: event.sourceWasPublic === true }
      : null,
  }
}

function sharedGroups(event: EventRecord) {
  return (event.groupShares ?? [])
    .map((s) => s.group)
    .filter((g): g is { id: string; name: string; slug: string } => Boolean(g))
}

/**
 * スコープに応じてフィールドを削ぎ落としたオブジェクトを返す。
 * PUBLIC には groupNote / groupLocation / privateMemo のキーが存在しない。
 * GROUP には privateMemo のキーが存在しない。
 */
export function serializeEvent(event: EventRecord, scope: 'OWNER'): OwnerEventDTO
export function serializeEvent(event: EventRecord, scope: 'GROUP'): GroupEventDTO
export function serializeEvent(event: EventRecord, scope: 'PUBLIC'): PublicEventDTO
export function serializeEvent(event: EventRecord, scope: Scope): EventDTO
export function serializeEvent(event: EventRecord, scope: Scope): EventDTO {
  if (scope === 'PUBLIC') {
    return { ...baseFields(event, 'PUBLIC'), scope: 'PUBLIC' }
  }

  if (scope === 'GROUP') {
    return {
      ...baseFields(event, 'GROUP'),
      scope: 'GROUP',
      groupNote: event.groupNote,
      groupLocation: event.groupLocation,
      sharedGroups: sharedGroups(event),
    }
  }

  return {
    ...baseFields(event, 'OWNER'),
    scope: 'OWNER',
    groupNote: event.groupNote,
    groupLocation: event.groupLocation,
    sharedGroups: sharedGroups(event),
    privateMemo: event.privateMemo,
    publicLockEnabled: event.publicLockEnabled,
    publicUnlockedAt: event.publicUnlockedAt?.toISOString() ?? null,
    publishedAt: event.publishedAt?.toISOString() ?? null,
    sourceEventId: event.sourceEventId,
  }
}

/**
 * 閲覧者向けにシリアライズする。見られない場合は null。
 */
export function serializeForViewer(
  event: EventRecord,
  viewerId: string | null,
  viewerGroupIds: readonly string[] = [],
): EventDTO | null {
  const scope = resolveScope(event, viewerId, viewerGroupIds)
  return scope ? serializeEvent(event, scope) : null
}

// ---------------------------------------------------------------------------
// 一般公開ガード
// ---------------------------------------------------------------------------

export class PublicLockedError extends Error {
  constructor() {
    super(
      '一般公開禁止フラグがONです。先にロックを解除してから一般公開してください。',
    )
    this.name = 'PublicLockedError'
  }
}

/** 一般公開してよいかを検査する。ロック中なら PublicLockedError。 */
export function assertCanSetPublic(event: { publicLockEnabled: boolean }): void {
  if (event.publicLockEnabled) throw new PublicLockedError()
}

/**
 * コピー物を一般公開する際に注意喚起ダイアログを出すべきか。
 * 元イベントが一般公開でなかった（＝グループ限定だった）場合に true。
 */
export function needsRepublishWarning(event: {
  sourceEventId: string | null
  sourceWasPublic: boolean | null
}): boolean {
  return Boolean(event.sourceEventId) && event.sourceWasPublic !== true
}

// ---------------------------------------------------------------------------
// 一覧クエリの where 句
// ---------------------------------------------------------------------------

/**
 * 閲覧者が見てよいイベントだけに絞る Prisma の where 句を一元生成する。
 * 一覧系のクエリは必ずこれを使うこと。
 */
export function buildEventListWhere(
  viewerId: string | null,
  viewerGroupIds: readonly string[] = [],
) {
  const or: object[] = [{ isPublic: true }]

  if (viewerId) or.push({ ownerId: viewerId })
  if (viewerGroupIds.length > 0) {
    or.push({ groupShares: { some: { groupId: { in: [...viewerGroupIds] } } } })
  }

  return { deletedAt: null, OR: or }
}

// ---------------------------------------------------------------------------
// UI 表示用ヘルパー
// ---------------------------------------------------------------------------

export type VisibilityLabel = 'PRIVATE' | 'GROUP' | 'PUBLIC' | 'GROUP_AND_PUBLIC'

/**
 * 加算的な公開範囲を、UI バッジ向けの1ラベルに畳む。
 * 「グループにも共有しつつ一般公開」という状態が表現できることが重要。
 */
export function visibilityLabel(event: {
  isPublic: boolean
  groupShares?: { groupId: string }[] | null
}): VisibilityLabel {
  const shared = (event.groupShares?.length ?? 0) > 0
  if (event.isPublic && shared) return 'GROUP_AND_PUBLIC'
  if (event.isPublic) return 'PUBLIC'
  if (shared) return 'GROUP'
  return 'PRIVATE'
}

export const VISIBILITY_LABEL_TEXT: Record<VisibilityLabel, string> = {
  PRIVATE: '自分のみ',
  GROUP: 'グループ公開',
  PUBLIC: '一般公開',
  GROUP_AND_PUBLIC: 'グループ公開＋一般公開',
}

// ---------------------------------------------------------------------------
// コピー
// ---------------------------------------------------------------------------

/**
 * コピー元から引き継ぐフィールドを組み立てる。
 *
 * 引き継ぐのは **公開欄と日時だけ**。groupNote / groupLocation / privateMemo は
 * そもそも取得 API のレスポンスに載っていないため構造的にコピーできないが、
 * ここでも明示的に落として二重に保証する。
 *
 * 生成されるイベントは必ず「自分のみ・ロックON」から始まる。
 */
export function buildCopyPayload(
  source: EventRecord,
  newOwnerId: string,
): {
  ownerId: string
  publicTitle: string
  publicDescription: string | null
  publicLocation: string | null
  startAt: Date
  endAt: Date
  allDay: boolean
  timeZone: string
  isPublic: false
  publicLockEnabled: true
  sourceEventId: string
  sourceOwnerName: string | null
  sourceWasPublic: boolean
} {
  return {
    ownerId: newOwnerId,
    publicTitle: source.publicTitle,
    publicDescription: source.publicDescription,
    publicLocation: source.publicLocation,
    startAt: source.startAt,
    endAt: source.endAt,
    allDay: source.allDay,
    timeZone: source.timeZone,
    isPublic: false,
    publicLockEnabled: true,
    sourceEventId: source.id,
    sourceOwnerName: source.owner?.displayName ?? null,
    sourceWasPublic: source.isPublic,
  }
}
