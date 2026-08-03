import { notFound, redirect } from 'next/navigation'
import { prisma } from '@/lib/prisma'
import { getViewer } from '@/lib/session'
import { eventInclude } from '@/lib/events'
import { listMyGroups } from '@/lib/groups'
import { EventForm } from '@/components/EventForm'
import { updateEventAction } from '../../actions'
import { toLocalInputValue } from '@/lib/calendar'

export const dynamic = 'force-dynamic'

export default async function EditEventPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const viewer = await getViewer()
  if (!viewer) redirect('/login')

  const actor = { id: viewer.id, groupIds: viewer.groupIds }
  const row = await prisma.event.findUnique({ where: { id }, include: eventInclude })
  if (!row || row.deletedAt || row.ownerId !== viewer.id) notFound()

  const groups = await listMyGroups(actor)

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <h1 className="text-xl font-bold">イベントを編集</h1>

      {row.isPublic && (
        <p className="rounded border border-orange-300 bg-orange-50 px-3 py-2 text-sm text-orange-900">
          🌐 このイベントは<strong>一般公開中</strong>
          です。公開欄への変更はすぐに外部へ反映されます。
        </p>
      )}

      <EventForm
        action={updateEventAction}
        submitLabel="保存する"
        groups={groups.map((g) => ({ id: g.id, name: g.name }))}
        initial={{
          id: row.id,
          publicTitle: row.publicTitle,
          publicDescription: row.publicDescription ?? '',
          publicLocation: row.publicLocation ?? '',
          groupNote: row.groupNote ?? '',
          groupLocation: row.groupLocation ?? '',
          privateMemo: row.privateMemo ?? '',
          startAt: toLocalInputValue(row.startAt),
          endAt: toLocalInputValue(row.endAt),
          allDay: row.allDay,
          groupIds: row.groupShares.map((s) => s.groupId),
        }}
      />
    </div>
  )
}
