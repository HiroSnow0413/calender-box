import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { GroupRole } from '@prisma/client'
import { getViewer } from '@/lib/session'
import { GROUP_ROLE_TEXT, getGroupForMember } from '@/lib/groups'
import { NotFoundError } from '@/lib/events'
import { prisma } from '@/lib/prisma'
import { fmtDateTime } from '@/lib/calendar'
import { InviteLink } from '@/components/InviteLink'
import {
  changeRoleAction,
  createInviteAction,
  removeMemberAction,
  revokeInviteAction,
  updateGroupAction,
} from '../actions'

export const dynamic = 'force-dynamic'

export default async function GroupDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const viewer = await getViewer()
  if (!viewer) redirect('/login')

  const actor = { id: viewer.id, groupIds: viewer.groupIds }

  let data
  try {
    data = await getGroupForMember(actor, id)
  } catch (error) {
    if (error instanceof NotFoundError) notFound()
    throw error
  }
  const { group, myRole } = data
  const isAdmin = myRole === GroupRole.OWNER || myRole === GroupRole.ADMIN

  const publicEventCount = await prisma.event.count({
    where: { deletedAt: null, isPublic: true, groupShares: { some: { groupId: id } } },
  })

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div>
        <h1 className="text-2xl font-bold">{group.name}</h1>
        {group.description && <p className="mt-1 text-stone-600">{group.description}</p>}
        <p className="mt-1 text-xs text-stone-500">
          {group.members.length} 人 ・ あなたは{GROUP_ROLE_TEXT[myRole]}
        </p>
      </div>

      {/* --------- 公開カレンダー --------- */}
      <section className="rounded-lg border border-stone-200 bg-white p-4">
        <h2 className="mb-2 font-semibold">🌐 グループの一般公開カレンダー</h2>
        <p className="mb-3 text-sm text-stone-600">
          このグループに共有され、かつ<strong>作成者が一般公開したイベント</strong>
          だけが掲載されます。グループ欄の内容は掲載されません。
        </p>
        {group.publicCalendarEnabled ? (
          <p className="text-sm">
            公開中:{' '}
            <Link href={`/g/${group.slug}`} className="underline">
              /g/{group.slug}
            </Link>{' '}
            <span className="text-stone-500">（掲載中 {publicEventCount} 件）</span>
          </p>
        ) : (
          <p className="text-sm text-stone-600">
            公開カレンダーは無効です（URL: /g/{group.slug}）。
          </p>
        )}
      </section>

      {/* --------- 設定（管理者） --------- */}
      {isAdmin && (
        <section className="rounded-lg border border-stone-200 bg-white p-4">
          <h2 className="mb-3 font-semibold">グループ設定</h2>
          <form action={updateGroupAction} className="space-y-3">
            <input type="hidden" name="groupId" value={group.id} />
            <div>
              <label className="field-label" htmlFor="name">
                グループ名
              </label>
              <input id="name" name="name" defaultValue={group.name} className="field-input" />
            </div>
            <div>
              <label className="field-label" htmlFor="description">
                説明
              </label>
              <textarea
                id="description"
                name="description"
                rows={2}
                defaultValue={group.description ?? ''}
                className="field-input"
              />
            </div>
            <label className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                name="publicCalendarEnabled"
                defaultChecked={group.publicCalendarEnabled}
                className="mt-1"
              />
              <span>
                一般公開カレンダー（/g/{group.slug}）を有効にする
                <span className="block text-xs text-stone-500">
                  有効にしても、掲載されるのは作成者が個別に一般公開したイベントだけです。
                </span>
              </span>
            </label>
            <button type="submit" className="btn-primary">
              保存する
            </button>
          </form>
        </section>
      )}

      {/* --------- 招待 --------- */}
      {isAdmin && (
        <section className="rounded-lg border border-stone-200 bg-white p-4">
          <div className="mb-3 flex items-center gap-3">
            <h2 className="font-semibold">招待リンク</h2>
            <form action={createInviteAction} className="ml-auto">
              <input type="hidden" name="groupId" value={group.id} />
              <button type="submit" className="btn-secondary">
                ＋ 招待リンクを発行
              </button>
            </form>
          </div>
          {group.invites.length === 0 ? (
            <p className="text-sm text-stone-600">有効な招待リンクはありません。</p>
          ) : (
            <ul className="space-y-2">
              {group.invites.map((invite) => (
                <li key={invite.id} className="rounded border border-stone-200 p-2">
                  <InviteLink token={invite.token} />
                  <div className="mt-1 flex items-center gap-3 text-xs text-stone-500">
                    <span>有効期限 {fmtDateTime(invite.expiresAt)}</span>
                    <span>使用 {invite.usedCount} 回</span>
                    <form action={revokeInviteAction} className="ml-auto">
                      <input type="hidden" name="groupId" value={group.id} />
                      <input type="hidden" name="inviteId" value={invite.id} />
                      <button type="submit" className="text-red-600 hover:underline">
                        無効にする
                      </button>
                    </form>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {/* --------- メンバー --------- */}
      <section className="rounded-lg border border-stone-200 bg-white p-4">
        <h2 className="mb-3 font-semibold">メンバー</h2>
        <ul className="divide-y divide-stone-100">
          {group.members.map((m) => (
            <li key={m.id} className="flex flex-wrap items-center gap-2 py-2 text-sm">
              <span className="font-medium">{m.user.displayName}</span>
              {m.userId === viewer.id && <span className="text-xs text-stone-500">(あなた)</span>}
              <span className="rounded bg-stone-100 px-2 py-0.5 text-xs">
                {GROUP_ROLE_TEXT[m.role]}
              </span>

              <div className="ml-auto flex items-center gap-2">
                {myRole === GroupRole.OWNER && m.userId !== viewer.id && (
                  <form action={changeRoleAction} className="flex items-center gap-1">
                    <input type="hidden" name="groupId" value={group.id} />
                    <input type="hidden" name="userId" value={m.userId} />
                    <select
                      name="role"
                      defaultValue={m.role}
                      className="rounded border border-stone-300 px-1 py-0.5 text-xs"
                    >
                      <option value="OWNER">オーナー</option>
                      <option value="ADMIN">管理者</option>
                      <option value="MEMBER">メンバー</option>
                    </select>
                    <button type="submit" className="text-xs text-stone-600 hover:underline">
                      変更
                    </button>
                  </form>
                )}
                {(isAdmin || m.userId === viewer.id) && (
                  <form action={removeMemberAction}>
                    <input type="hidden" name="groupId" value={group.id} />
                    <input type="hidden" name="userId" value={m.userId} />
                    <button type="submit" className="text-xs text-red-600 hover:underline">
                      {m.userId === viewer.id ? '退出' : '除外'}
                    </button>
                  </form>
                )}
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
