/**
 * 開発用シードデータ。
 * 「自分のみ / グループ公開 / グループ公開＋一般公開」の3状態と、
 * コピー由来のイベントを一通り作る。
 */
import { PrismaClient, GroupRole } from '@prisma/client'
import bcrypt from 'bcryptjs'

const prisma = new PrismaClient()

const PASSWORD = 'password123'

function at(dayOffset: number, hour: number, minute = 0): Date {
  const d = new Date()
  d.setUTCHours(0, 0, 0, 0)
  d.setUTCDate(d.getUTCDate() + dayOffset)
  // Asia/Tokyo の hour 時 = UTC の hour-9 時
  d.setUTCHours(hour - 9, minute, 0, 0)
  return d
}

async function main() {
  console.log('シードデータを投入します…')

  await prisma.eventAuditLog.deleteMany()
  await prisma.eventSubscription.deleteMany()
  await prisma.eventGroupShare.deleteMany()
  await prisma.event.deleteMany()
  await prisma.groupInvite.deleteMany()
  await prisma.groupMember.deleteMany()
  await prisma.group.deleteMany()
  await prisma.apiToken.deleteMany()
  await prisma.user.deleteMany()

  const passwordHash = await bcrypt.hash(PASSWORD, 10)

  const [alice, bob, carol] = await Promise.all([
    prisma.user.create({
      data: { email: 'alice@example.com', displayName: 'アリス', passwordHash },
    }),
    prisma.user.create({
      data: { email: 'bob@example.com', displayName: 'ボブ', passwordHash },
    }),
    prisma.user.create({
      data: { email: 'carol@example.com', displayName: 'キャロル', passwordHash },
    }),
  ])

  // --- グループ ---
  const fanclub = await prisma.group.create({
    data: {
      name: 'スターライト ファンクラブ',
      description: 'アイドルグループ「スターライト」のファン有志の会',
      slug: 'starlight-fc',
      publicCalendarEnabled: true,
      members: {
        create: [
          { userId: alice.id, role: GroupRole.OWNER },
          { userId: bob.id, role: GroupRole.MEMBER },
        ],
      },
    },
  })

  const team = await prisma.group.create({
    data: {
      name: '開発チーム',
      description: '社内の開発チーム',
      slug: 'dev-team',
      members: {
        create: [
          { userId: alice.id, role: GroupRole.OWNER },
          { userId: carol.id, role: GroupRole.ADMIN },
        ],
      },
    },
  })

  // --- ① 自分のみ ---
  await prisma.event.create({
    data: {
      ownerId: alice.id,
      publicTitle: '歯医者',
      publicLocation: '駅前デンタルクリニック',
      privateMemo: '保険証を忘れずに',
      startAt: at(1, 10),
      endAt: at(1, 11),
      isPublic: false,
      publicLockEnabled: true,
      auditLogs: { create: { actorId: alice.id, action: 'CREATE' } },
    },
  })

  // --- ② グループ公開のみ（一般公開ロックON） ---
  await prisma.event.create({
    data: {
      ownerId: alice.id,
      publicTitle: 'ファンクラブ定例ミーティング',
      publicDescription: '次回イベントの役割分担を決めます',
      publicLocation: '渋谷区民会館',
      groupLocation: '3F 第2会議室（受付で「スターライトFC」と伝える）',
      groupNote: '会費 500円を当日集めます。飲み物は各自持参。',
      privateMemo: '議事録係を誰かに頼む',
      startAt: at(3, 19),
      endAt: at(3, 21),
      isPublic: false,
      publicLockEnabled: true,
      groupShares: { create: { groupId: fanclub.id } },
      auditLogs: {
        create: [
          { actorId: alice.id, action: 'CREATE' },
          { actorId: alice.id, action: 'GROUP_SHARE_ADD', detail: fanclub.id },
        ],
      },
    },
  })

  // --- ③ グループ公開 ＋ 一般公開（同一レコード） ---
  const liveEvent = await prisma.event.create({
    data: {
      ownerId: alice.id,
      publicTitle: 'スターライト 夏の野外ライブ 2026',
      publicDescription:
        '今年も野外ライブを開催します。開場 16:00 / 開演 17:00。チケットは公式サイトから。',
      publicLocation: '横浜アリーナ',
      groupLocation: '22番ゲート前 15:30 集合',
      groupNote: 'FC先行の座席は Aブロック 12〜15列。うちわは規定サイズを厳守。',
      privateMemo: '双眼鏡とタオルを持っていく',
      startAt: at(14, 17),
      endAt: at(14, 20),
      isPublic: true,
      publicLockEnabled: false,
      publicUnlockedAt: new Date(),
      publishedAt: new Date(),
      groupShares: { create: { groupId: fanclub.id } },
      auditLogs: {
        create: [
          { actorId: alice.id, action: 'CREATE' },
          { actorId: alice.id, action: 'GROUP_SHARE_ADD', detail: fanclub.id },
          { actorId: alice.id, action: 'PUBLIC_UNLOCK' },
          { actorId: alice.id, action: 'PUBLISH_PUBLIC' },
        ],
      },
    },
  })

  // --- ④ 別グループのイベント（キャロルには見えるがボブには見えない） ---
  await prisma.event.create({
    data: {
      ownerId: alice.id,
      publicTitle: 'スプリント計画',
      publicLocation: 'オンライン',
      groupNote: 'Zoom リンクは社内 Wiki を参照',
      startAt: at(2, 14),
      endAt: at(2, 15),
      isPublic: false,
      publicLockEnabled: true,
      groupShares: { create: { groupId: team.id } },
      auditLogs: { create: { actorId: alice.id, action: 'CREATE' } },
    },
  })

  // --- ⑤ 一般公開イベント（別の作成者） ---
  await prisma.event.create({
    data: {
      ownerId: carol.id,
      publicTitle: '地域クリーンアップ活動',
      publicDescription: '公園の清掃ボランティアです。軍手は用意します。どなたでも参加歓迎。',
      publicLocation: '中央公園 噴水前',
      startAt: at(7, 9),
      endAt: at(7, 11),
      isPublic: true,
      publicLockEnabled: false,
      publicUnlockedAt: new Date(),
      publishedAt: new Date(),
      auditLogs: {
        create: [
          { actorId: carol.id, action: 'CREATE' },
          { actorId: carol.id, action: 'PUBLIC_UNLOCK' },
          { actorId: carol.id, action: 'PUBLISH_PUBLIC' },
        ],
      },
    },
  })

  // --- ⑥ ボブがライブをコピー（公開欄のみ引き継ぎ・ロックON） ---
  await prisma.event.create({
    data: {
      ownerId: bob.id,
      publicTitle: liveEvent.publicTitle,
      publicDescription: liveEvent.publicDescription,
      publicLocation: liveEvent.publicLocation,
      startAt: liveEvent.startAt,
      endAt: liveEvent.endAt,
      isPublic: false,
      publicLockEnabled: true,
      sourceEventId: liveEvent.id,
      sourceOwnerName: alice.displayName,
      sourceWasPublic: true,
      privateMemo: '有給を取る',
      auditLogs: { create: { actorId: bob.id, action: 'COPY_FROM', detail: liveEvent.id } },
    },
  })

  // --- ⑦ ボブがクリーンアップを参照インポート ---
  const cleanup = await prisma.event.findFirst({ where: { publicTitle: '地域クリーンアップ活動' } })
  if (cleanup) {
    await prisma.eventSubscription.create({ data: { userId: bob.id, eventId: cleanup.id } })
  }

  console.log('完了しました。')
  console.log('  ログイン: alice@example.com / bob@example.com / carol@example.com')
  console.log(`  パスワード: ${PASSWORD}`)
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
