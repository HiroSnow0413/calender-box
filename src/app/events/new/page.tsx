import { redirect } from 'next/navigation'
import { getViewer } from '@/lib/session'
import { listMyGroups } from '@/lib/groups'
import { EventForm } from '@/components/EventForm'
import { createEventAction } from '../actions'
import { parseAnchor, toLocalInputValue } from '@/lib/calendar'

export const dynamic = 'force-dynamic'

interface PageProps {
  searchParams: Promise<{ date?: string }>
}

export default async function NewEventPage({ searchParams }: PageProps) {
  const viewer = await getViewer()
  if (!viewer) redirect('/login')

  const params = await searchParams
  const groups = await listMyGroups({ id: viewer.id, groupIds: viewer.groupIds })

  // 既定は指定日（未指定なら今日）の 10:00〜11:00
  const anchor = parseAnchor(params.date)
  const start = new Date(anchor.getTime() + 10 * 60 * 60 * 1000)
  const end = new Date(start.getTime() + 60 * 60 * 1000)

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <h1 className="text-xl font-bold">イベントを作成</h1>
      <EventForm
        action={createEventAction}
        submitLabel="作成する"
        groups={groups.map((g) => ({ id: g.id, name: g.name }))}
        initial={{
          publicTitle: '',
          publicDescription: '',
          publicLocation: '',
          groupNote: '',
          groupLocation: '',
          privateMemo: '',
          startAt: toLocalInputValue(start),
          endAt: toLocalInputValue(end),
          allDay: false,
          groupIds: [],
        }}
      />
    </div>
  )
}
