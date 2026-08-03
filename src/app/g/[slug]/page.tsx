import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getViewer } from '@/lib/session'
import { getPublicGroupBySlug } from '@/lib/groups'
import { listPublicEvents } from '@/lib/events'
import { PublicEventList } from '@/components/PublicEventList'
import type { PublicEventDTO } from '@/lib/visibility'

export const dynamic = 'force-dynamic'

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>
}): Promise<Metadata> {
  const { slug } = await params
  const group = await getPublicGroupBySlug(slug)
  if (!group) return { title: 'ページが見つかりません' }
  return {
    title: `${group.name} の公開カレンダー`,
    description: group.description ?? undefined,
  }
}

/**
 * グループの一般公開カレンダー。未ログインでも閲覧できる。
 *
 * 掲載条件は「このグループに共有されている」かつ「作成者が一般公開している」の両方。
 * グループに共有されただけのイベントは絶対に出ない。
 */
export default async function PublicGroupCalendarPage({
  params,
}: {
  params: Promise<{ slug: string }>
}) {
  const { slug } = await params
  const group = await getPublicGroupBySlug(slug)
  if (!group) notFound()

  const viewer = await getViewer()
  const events = (await listPublicEvents({ groupSlug: slug, take: 200 })) as PublicEventDTO[]

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="rounded-lg border border-orange-200 bg-orange-50 p-4">
        <p className="text-xs font-medium text-orange-700">🌐 グループの公開カレンダー</p>
        <h1 className="mt-1 text-2xl font-bold text-orange-950">{group.name}</h1>
        {group.description && <p className="mt-1 text-sm text-orange-900">{group.description}</p>}
      </div>

      <PublicEventList
        events={events}
        canImport={Boolean(viewer)}
        emptyMessage="このグループが一般公開しているイベントはまだありません。"
      />

      <p className="text-center text-xs text-stone-500">
        表示されているのは、グループのメンバーが一般公開したイベントのみです。
      </p>
    </div>
  )
}
