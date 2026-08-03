import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getViewer } from '@/lib/session'
import { GROUP_ROLE_TEXT, listMyGroups } from '@/lib/groups'

export const dynamic = 'force-dynamic'

export default async function GroupsPage() {
  const viewer = await getViewer()
  if (!viewer) redirect('/login')

  const groups = await listMyGroups({ id: viewer.id, groupIds: viewer.groupIds })

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex items-center gap-3">
        <h1 className="text-xl font-bold">グループ</h1>
        <Link href="/groups/new" className="btn-primary ml-auto">
          ＋ グループを作成
        </Link>
      </div>

      {groups.length === 0 ? (
        <div className="rounded-lg border border-stone-200 bg-white p-8 text-center">
          <p className="text-sm text-stone-600">
            まだグループがありません。グループを作ると、イベントの共有先として選べるようになります。
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-stone-200 overflow-hidden rounded-lg border border-stone-200 bg-white">
          {groups.map((g) => (
            <li key={g.id}>
              <Link href={`/groups/${g.id}`} className="flex items-center gap-3 p-4 hover:bg-stone-50">
                <div className="flex-1">
                  <p className="font-medium">{g.name}</p>
                  {g.description && <p className="text-sm text-stone-600">{g.description}</p>}
                  <p className="mt-1 text-xs text-stone-500">
                    {g._count.members} 人 ・ あなたは{GROUP_ROLE_TEXT[g.members[0].role]}
                    {g.publicCalendarEnabled && ' ・ 🌐 公開カレンダー有効'}
                  </p>
                </div>
                <span className="text-stone-400">›</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
