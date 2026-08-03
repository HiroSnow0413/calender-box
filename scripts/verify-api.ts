/**
 * API 経由で可視性モデルを検証するスクリプト。
 *   npx tsx scripts/verify-api.ts
 *
 * 開発サーバーが起動していること、シードが投入済みであることが前提。
 */
import { PrismaClient } from '@prisma/client'
import { createApiToken } from '../src/lib/api-tokens'

const prisma = new PrismaClient()
const BASE = process.env.BASE_URL ?? 'http://localhost:3000'

let failures = 0

function check(label: string, condition: boolean, detail?: unknown) {
  if (condition) {
    console.log(`  ✅ ${label}`)
  } else {
    failures += 1
    console.log(`  ❌ ${label}`)
    if (detail !== undefined) console.log(`     → ${JSON.stringify(detail)}`)
  }
}

async function call(token: string, path: string, init: { method?: string; body?: unknown } = {}) {
  const res = await fetch(`${BASE}/api/v1${path}`, {
    method: init.method ?? 'GET',
    headers: {
      authorization: `Bearer ${token}`,
      ...(init.body ? { 'content-type': 'application/json' } : {}),
    },
    body: init.body ? JSON.stringify(init.body) : undefined,
  })
  const text = await res.text()
  return { status: res.status, body: text ? JSON.parse(text) : null }
}

async function main() {
  const [alice, bob, carol] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { email: 'alice@example.com' } }),
    prisma.user.findUniqueOrThrow({ where: { email: 'bob@example.com' } }),
    prisma.user.findUniqueOrThrow({ where: { email: 'carol@example.com' } }),
  ])

  async function tokenFor(userId: string, scopes: Parameters<typeof createApiToken>[1]['scopes']) {
    const groupIds = (
      await prisma.groupMember.findMany({ where: { userId }, select: { groupId: true } })
    ).map((m) => m.groupId)
    const { raw } = await createApiToken({ id: userId, groupIds }, { name: 'verify', scopes })
    return raw
  }

  const aliceToken = await tokenFor(alice.id, ['events:read', 'events:write', 'groups:read'])
  const aliceFullToken = await tokenFor(alice.id, [
    'events:read',
    'events:write',
    'events:publish',
    'groups:read',
  ])
  const bobToken = await tokenFor(bob.id, ['events:read', 'events:write', 'events:publish'])
  const carolToken = await tokenFor(carol.id, ['events:read', 'events:write'])

  const liveEvent = await prisma.event.findFirstOrThrow({
    where: { publicTitle: 'スターライト 夏の野外ライブ 2026', ownerId: alice.id },
  })
  const meetingEvent = await prisma.event.findFirstOrThrow({
    where: { publicTitle: 'ファンクラブ定例ミーティング' },
  })
  const teamEvent = await prisma.event.findFirstOrThrow({ where: { publicTitle: 'スプリント計画' } })
  const dentist = await prisma.event.findFirstOrThrow({ where: { publicTitle: '歯医者' } })

  console.log('\n▸ フィールドのスコープ分離')
  {
    const owner = await call(aliceToken, `/events/${liveEvent.id}`)
    check('所有者は全欄を取得できる', owner.body?.event?.privateMemo === '双眼鏡とタオルを持っていく')

    const member = await call(bobToken, `/events/${liveEvent.id}`)
    check('グループメンバーはグループ欄まで見える', member.body?.event?.groupNote?.includes('Aブロック'))
    check(
      'グループメンバーに privateMemo のキーが存在しない',
      !('privateMemo' in (member.body?.event ?? {})),
      member.body?.event,
    )
    check(
      'グループメンバーに publicLockEnabled のキーが存在しない',
      !('publicLockEnabled' in (member.body?.event ?? {})),
    )

    const outsider = await call(carolToken, `/events/${liveEvent.id}`)
    check('非メンバーは一般公開スコープで見える', outsider.body?.event?.scope === 'PUBLIC')
    check(
      '非メンバーに groupNote / groupLocation / privateMemo のキーが存在しない',
      !('groupNote' in (outsider.body?.event ?? {})) &&
        !('groupLocation' in (outsider.body?.event ?? {})) &&
        !('privateMemo' in (outsider.body?.event ?? {})),
      outsider.body?.event,
    )
    check(
      '非メンバーのレスポンス本文にグループ限定の文字列が現れない',
      !JSON.stringify(outsider.body).includes('22番ゲート') &&
        !JSON.stringify(outsider.body).includes('Aブロック'),
    )
  }

  console.log('\n▸ 閲覧できないイベントは 404（403 だと存在が漏れる）')
  {
    check('非メンバーはグループ限定イベントを取得できない', (await call(carolToken, `/events/${meetingEvent.id}`)).status === 404)
    check('別グループのイベントも取得できない', (await call(bobToken, `/events/${teamEvent.id}`)).status === 404)
    check('他人の「自分のみ」イベントは取得できない', (await call(bobToken, `/events/${dentist.id}`)).status === 404)
  }

  console.log('\n▸ 一般公開ロック（API から迂回できないこと）')
  {
    const locked = await call(bobToken, `/events/${meetingEvent.id}/publish`, {
      method: 'POST',
      body: { isPublic: true },
    })
    check('他人のイベントは公開できない (404)', locked.status === 404)

    const created = await call(aliceFullToken, '/events', {
      method: 'POST',
      body: {
        publicTitle: '検証用イベント',
        startAt: new Date(Date.now() + 86400000).toISOString(),
        endAt: new Date(Date.now() + 90000000).toISOString(),
      },
    })
    check('API で作成したイベントはロックONで始まる', created.body?.event?.publicLockEnabled === true)
    check('API で作成したイベントは非公開で始まる', created.body?.event?.isPublic === false)

    const newId = created.body.event.id
    const blocked = await call(aliceFullToken, `/events/${newId}/publish`, {
      method: 'POST',
      body: { isPublic: true },
    })
    check(
      'events:publish スコープがあってもロック中は公開できない (409)',
      blocked.status === 409 && blocked.body?.error?.code === 'public_locked',
      blocked.body,
    )

    check(
      'API にロック解除のエンドポイントが存在しない',
      (
        await fetch(`${BASE}/api/v1/events/${newId}/public-lock`, {
          method: 'POST',
          headers: { authorization: `Bearer ${aliceFullToken}` },
        })
      ).status === 404,
    )

    // 人間が UI で解除した状態を再現し、そのあとなら公開できることを確認
    await prisma.event.update({
      where: { id: newId },
      data: { publicLockEnabled: false, publicUnlockedAt: new Date() },
    })
    const published = await call(aliceFullToken, `/events/${newId}/publish`, {
      method: 'POST',
      body: { isPublic: true },
    })
    check('人がロックを解除した後なら API から公開できる', published.body?.event?.isPublic === true)

    const noScope = await call(aliceToken, `/events/${newId}/publish`, {
      method: 'POST',
      body: { isPublic: false },
    })
    check(
      'events:publish スコープのないトークンは公開操作を拒否される (403)',
      noScope.status === 403 && noScope.body?.error?.code === 'insufficient_scope',
      noScope.body,
    )

    await prisma.event.delete({ where: { id: newId } })
  }

  console.log('\n▸ コピー')
  {
    const copied = await call(bobToken, `/events/${meetingEvent.id}/copy`, { method: 'POST' })
    check('グループメンバーはグループ限定イベントをコピーできる', copied.status === 201)

    const copy = copied.body.event
    check('コピーに公開欄が引き継がれる', copy.publicTitle === 'ファンクラブ定例ミーティング')
    check('コピーにグループ欄が引き継がれない', !copy.groupNote && !copy.groupLocation, copy)
    check('コピーに非公開欄が引き継がれない', !copy.privateMemo)
    check('コピーは自分のみ・ロックONで始まる', copy.isPublic === false && copy.publicLockEnabled === true)
    check('コピー元が記録される', copy.source?.ownerName === 'アリス' && copy.source?.wasPublic === false)

    const rejected = await call(carolToken, `/events/${meetingEvent.id}/copy`, { method: 'POST' })
    check('閲覧できないイベントはコピーもできない (404)', rejected.status === 404)

    await prisma.event.delete({ where: { id: copy.id } })
  }

  console.log('\n▸ 加算的な公開範囲（TimeTree の二重入力問題）')
  {
    const owner = await call(aliceToken, `/events/${liveEvent.id}`)
    check(
      '1レコードがグループ共有と一般公開を同時に持つ',
      owner.body.event.isPublic === true && owner.body.event.sharedGroups.length === 1,
      owner.body.event,
    )

    const publicList = await (await fetch(`${BASE}/api/v1/public/events?group=starlight-fc`)).json()
    check(
      'グループの公開カレンダーに同じレコードが1件だけ載る',
      publicList.events.length === 1 && publicList.events[0].id === liveEvent.id,
    )
    check(
      'グループ限定のイベントは公開カレンダーに載らない',
      !publicList.events.some((e: { id: string }) => e.id === meetingEvent.id),
    )
  }

  console.log('\n▸ 参照インポート（購読）が可視性に追従する')
  {
    const cleanup = await prisma.event.findFirstOrThrow({ where: { publicTitle: '地域クリーンアップ活動' } })

    const before = await call(bobToken, '/events?from=2020-01-01T00:00:00Z&to=2030-01-01T00:00:00Z')
    check(
      '購読したイベントが自分のカレンダーに出る',
      before.body.events.some((e: { id: string }) => e.id === cleanup.id),
    )

    await prisma.event.update({ where: { id: cleanup.id }, data: { isPublic: false } })
    const after = await call(bobToken, '/events?from=2020-01-01T00:00:00Z&to=2030-01-01T00:00:00Z')
    check(
      '元が非公開に戻ると購読者のカレンダーから消える',
      !after.body.events.some((e: { id: string }) => e.id === cleanup.id),
    )
    check('元が非公開に戻ると個別取得も 404', (await call(bobToken, `/events/${cleanup.id}`)).status === 404)

    await prisma.event.update({ where: { id: cleanup.id }, data: { isPublic: true } })
  }

  console.log('\n▸ 認証')
  {
    check('トークンなしは 401', (await (await fetch(`${BASE}/api/v1/events`)).status) === 401)
    check('でたらめなトークンは 401', (await call('cbx_invalid', '/events')).status === 401)
  }

  await prisma.apiToken.deleteMany({ where: { name: 'verify' } })

  console.log(failures === 0 ? '\n✅ すべての検証に成功しました\n' : `\n❌ ${failures} 件失敗しました\n`)
  process.exit(failures === 0 ? 0 : 1)
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
