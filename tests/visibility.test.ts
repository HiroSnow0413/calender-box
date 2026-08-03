import { describe, it, expect } from 'vitest'
import {
  resolveScope,
  serializeEvent,
  serializeForViewer,
  assertCanSetPublic,
  PublicLockedError,
  needsRepublishWarning,
  buildEventListWhere,
  visibilityLabel,
  buildCopyPayload,
  type EventRecord,
} from '@/lib/visibility'

const OWNER = 'user_owner'
const MEMBER = 'user_member'
const STRANGER = 'user_stranger'
const GROUP_A = 'group_a'
const GROUP_B = 'group_b'

function makeEvent(overrides: Partial<EventRecord> = {}): EventRecord {
  return {
    id: 'evt_1',
    ownerId: OWNER,
    owner: { id: OWNER, displayName: 'オーナー太郎' },
    publicTitle: 'ライブ',
    publicDescription: '公開してよい説明',
    publicLocation: '東京ドーム',
    groupNote: 'グループ限定の連絡事項',
    groupLocation: '楽屋口 集合',
    privateMemo: '自分だけのメモ',
    startAt: new Date('2026-09-01T10:00:00Z'),
    endAt: new Date('2026-09-01T12:00:00Z'),
    allDay: false,
    timeZone: 'Asia/Tokyo',
    isPublic: false,
    publicLockEnabled: true,
    publicUnlockedAt: null,
    publishedAt: null,
    sourceEventId: null,
    sourceOwnerName: null,
    sourceWasPublic: null,
    deletedAt: null,
    createdAt: new Date('2026-08-01T00:00:00Z'),
    updatedAt: new Date('2026-08-01T00:00:00Z'),
    groupShares: [],
    ...overrides,
  }
}

/** 3つの公開状態 × 4種類の閲覧者 = 12組の網羅表。 */
const EVENT_STATES = {
  自分のみ: makeEvent(),
  グループ公開: makeEvent({
    groupShares: [{ groupId: GROUP_A, group: { id: GROUP_A, name: 'ファンクラブ', slug: 'fc' } }],
  }),
  一般公開: makeEvent({ isPublic: true, publicLockEnabled: false }),
} as const

const VIEWERS = {
  オーナー: { id: OWNER, groups: [GROUP_A] },
  共有先グループのメンバー: { id: MEMBER, groups: [GROUP_A] },
  非メンバー: { id: STRANGER, groups: [GROUP_B] },
  未ログイン: { id: null, groups: [] as string[] },
} as const

describe('resolveScope — 12組の網羅', () => {
  const expected: Record<keyof typeof EVENT_STATES, Record<keyof typeof VIEWERS, string | null>> = {
    自分のみ: {
      オーナー: 'OWNER',
      共有先グループのメンバー: null,
      非メンバー: null,
      未ログイン: null,
    },
    グループ公開: {
      オーナー: 'OWNER',
      共有先グループのメンバー: 'GROUP',
      非メンバー: null,
      未ログイン: null,
    },
    一般公開: {
      オーナー: 'OWNER',
      共有先グループのメンバー: 'PUBLIC',
      非メンバー: 'PUBLIC',
      未ログイン: 'PUBLIC',
    },
  }

  for (const stateName of Object.keys(EVENT_STATES) as (keyof typeof EVENT_STATES)[]) {
    for (const viewerName of Object.keys(VIEWERS) as (keyof typeof VIEWERS)[]) {
      it(`${stateName} × ${viewerName} → ${expected[stateName][viewerName] ?? '閲覧不可'}`, () => {
        const viewer = VIEWERS[viewerName]
        expect(resolveScope(EVENT_STATES[stateName], viewer.id, viewer.groups)).toBe(
          expected[stateName][viewerName],
        )
      })
    }
  }
})

describe('serializeEvent — スコープ外のキーが存在しないこと', () => {
  const event = makeEvent({
    isPublic: true,
    publicLockEnabled: false,
    groupShares: [{ groupId: GROUP_A, group: { id: GROUP_A, name: 'ファンクラブ', slug: 'fc' } }],
  })

  it('PUBLIC はグループ欄・非公開欄をキーごと含まない', () => {
    const dto = serializeEvent(event, 'PUBLIC')
    expect(dto).not.toHaveProperty('groupNote')
    expect(dto).not.toHaveProperty('groupLocation')
    expect(dto).not.toHaveProperty('privateMemo')
    expect(dto).not.toHaveProperty('sharedGroups')
    // JSON 化しても現れないこと
    expect(JSON.stringify(dto)).not.toContain('グループ限定の連絡事項')
    expect(JSON.stringify(dto)).not.toContain('自分だけのメモ')
    expect(JSON.stringify(dto)).not.toContain('楽屋口')
    // 公開欄は含まれる
    expect(dto.publicTitle).toBe('ライブ')
    expect(dto.publicLocation).toBe('東京ドーム')
  })

  it('GROUP はグループ欄を含み、非公開欄はキーごと含まない', () => {
    const dto = serializeEvent(event, 'GROUP')
    expect(dto.groupNote).toBe('グループ限定の連絡事項')
    expect(dto.groupLocation).toBe('楽屋口 集合')
    expect(dto).not.toHaveProperty('privateMemo')
    expect(JSON.stringify(dto)).not.toContain('自分だけのメモ')
    expect(dto.sharedGroups).toEqual([{ id: GROUP_A, name: 'ファンクラブ', slug: 'fc' }])
  })

  it('GROUP は公開ロックの状態を含まない（所有者だけの情報）', () => {
    const dto = serializeEvent(event, 'GROUP')
    expect(dto).not.toHaveProperty('publicLockEnabled')
    expect(dto).not.toHaveProperty('privateMemo')
  })

  it('OWNER は全フィールドを含む', () => {
    const dto = serializeEvent(event, 'OWNER')
    expect(dto.privateMemo).toBe('自分だけのメモ')
    expect(dto.groupNote).toBe('グループ限定の連絡事項')
    expect(dto.publicLockEnabled).toBe(false)
  })
})

describe('serializeForViewer — 閲覧不可なら null', () => {
  it('非メンバーは自分のみのイベントを取得できない', () => {
    expect(serializeForViewer(EVENT_STATES.自分のみ, STRANGER, [GROUP_B])).toBeNull()
  })

  it('未ログインはグループ公開イベントを取得できない', () => {
    expect(serializeForViewer(EVENT_STATES.グループ公開, null, [])).toBeNull()
  })

  it('削除済みイベントは所有者からも見えない', () => {
    const deleted = makeEvent({ deletedAt: new Date(), isPublic: true })
    expect(serializeForViewer(deleted, OWNER, [GROUP_A])).toBeNull()
  })
})

describe('加算的な公開範囲（TimeTree の二重入力問題への対応）', () => {
  const both = makeEvent({
    isPublic: true,
    publicLockEnabled: false,
    groupShares: [{ groupId: GROUP_A, group: { id: GROUP_A, name: 'ファンクラブ', slug: 'fc' } }],
  })

  it('1つのイベントがグループ公開と一般公開を同時に持てる', () => {
    expect(visibilityLabel(both)).toBe('GROUP_AND_PUBLIC')
  })

  it('グループメンバーは一般公開されていてもグループ欄まで見える（判定順）', () => {
    expect(resolveScope(both, MEMBER, [GROUP_A])).toBe('GROUP')
  })

  it('同じレコードから、外部の人には公開欄だけが見える', () => {
    expect(resolveScope(both, STRANGER, [GROUP_B])).toBe('PUBLIC')
    const dto = serializeEvent(both, 'PUBLIC')
    expect(dto).not.toHaveProperty('groupNote')
  })

  it('visibilityLabel は4状態を区別する', () => {
    expect(visibilityLabel(makeEvent())).toBe('PRIVATE')
    expect(visibilityLabel(EVENT_STATES.グループ公開)).toBe('GROUP')
    expect(visibilityLabel(EVENT_STATES.一般公開)).toBe('PUBLIC')
    expect(visibilityLabel(both)).toBe('GROUP_AND_PUBLIC')
  })
})

describe('一般公開ロック', () => {
  it('ロックONのイベントは一般公開できない', () => {
    expect(() => assertCanSetPublic({ publicLockEnabled: true })).toThrow(PublicLockedError)
  })

  it('ロック解除済みなら一般公開できる', () => {
    expect(() => assertCanSetPublic({ publicLockEnabled: false })).not.toThrow()
  })

  it('新規作成のデフォルトはロックON', () => {
    expect(makeEvent().publicLockEnabled).toBe(true)
  })
})

describe('コピー', () => {
  const source = makeEvent({
    isPublic: false,
    groupShares: [{ groupId: GROUP_A, group: { id: GROUP_A, name: 'ファンクラブ', slug: 'fc' } }],
  })

  it('公開欄と日時だけを引き継ぎ、グループ欄・非公開欄は含まない', () => {
    const payload = buildCopyPayload(source, MEMBER)
    expect(payload.publicTitle).toBe('ライブ')
    expect(payload.publicLocation).toBe('東京ドーム')
    expect(payload).not.toHaveProperty('groupNote')
    expect(payload).not.toHaveProperty('groupLocation')
    expect(payload).not.toHaveProperty('privateMemo')
    expect(JSON.stringify(payload)).not.toContain('グループ限定の連絡事項')
    expect(JSON.stringify(payload)).not.toContain('自分だけのメモ')
  })

  it('コピー物は必ず「自分のみ・ロックON」から始まる', () => {
    const payload = buildCopyPayload(source, MEMBER)
    expect(payload.isPublic).toBe(false)
    expect(payload.publicLockEnabled).toBe(true)
    expect(payload.ownerId).toBe(MEMBER)
  })

  it('引用元と、元が一般公開だったかを記録する', () => {
    const payload = buildCopyPayload(source, MEMBER)
    expect(payload.sourceEventId).toBe('evt_1')
    expect(payload.sourceOwnerName).toBe('オーナー太郎')
    expect(payload.sourceWasPublic).toBe(false)
  })

  it('元がグループ限定だったコピーの一般公開には注意喚起が必要', () => {
    expect(needsRepublishWarning({ sourceEventId: 'evt_1', sourceWasPublic: false })).toBe(true)
  })

  it('元が既に一般公開だったコピーには注意喚起は不要', () => {
    expect(needsRepublishWarning({ sourceEventId: 'evt_1', sourceWasPublic: true })).toBe(false)
  })

  it('コピーでない自作イベントには注意喚起は不要', () => {
    expect(needsRepublishWarning({ sourceEventId: null, sourceWasPublic: null })).toBe(false)
  })
})

describe('buildEventListWhere', () => {
  it('未ログインは一般公開のみ', () => {
    const where = buildEventListWhere(null, [])
    expect(where).toEqual({ deletedAt: null, OR: [{ isPublic: true }] })
  })

  it('ログイン済みは 一般公開 + 自分のもの + 所属グループ共有', () => {
    const where = buildEventListWhere(MEMBER, [GROUP_A, GROUP_B])
    expect(where.OR).toEqual([
      { isPublic: true },
      { ownerId: MEMBER },
      { groupShares: { some: { groupId: { in: [GROUP_A, GROUP_B] } } } },
    ])
  })

  it('削除済みは常に除外される', () => {
    expect(buildEventListWhere(MEMBER, [GROUP_A]).deletedAt).toBeNull()
  })
})
