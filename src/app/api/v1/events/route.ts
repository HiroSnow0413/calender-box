import { NextResponse } from 'next/server'
import { z } from 'zod'
import { createEvent, listCalendarEvents } from '@/lib/events'
import { handleApiError, parseDate, requirePrincipal } from '@/lib/api-response'

export const dynamic = 'force-dynamic'

const createSchema = z.object({
  publicTitle: z.string().min(1).max(120),
  publicDescription: z.string().max(4000).nullish(),
  publicLocation: z.string().max(200).nullish(),
  groupNote: z.string().max(4000).nullish(),
  groupLocation: z.string().max(200).nullish(),
  privateMemo: z.string().max(4000).nullish(),
  startAt: z.string().datetime(),
  endAt: z.string().datetime(),
  allDay: z.boolean().optional(),
  timeZone: z.string().optional(),
  groupIds: z.array(z.string()).optional(),
})

/** GET /api/v1/events?from=&to=  自分のカレンダーに載るイベント。 */
export async function GET(request: Request) {
  try {
    const principal = await requirePrincipal(request, 'events:read')
    const url = new URL(request.url)

    const now = new Date()
    const from = parseDate(url.searchParams.get('from'), now)
    const to = parseDate(
      url.searchParams.get('to'),
      new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000),
    )

    const entries = await listCalendarEvents(principal, { from, to })

    return NextResponse.json({
      events: entries.map((e) => ({ ...e.event, isOwn: e.isOwn, isSubscribed: e.isSubscribed })),
    })
  } catch (error) {
    return handleApiError(error)
  }
}

/**
 * POST /api/v1/events  イベントを作成する。
 * 作成されるイベントは必ず「自分のみ・一般公開ロックON」から始まる。
 * API から直接一般公開することはできない。
 */
export async function POST(request: Request) {
  try {
    const principal = await requirePrincipal(request, 'events:write')
    const body = createSchema.parse(await request.json())

    const created = await createEvent(principal, {
      ...body,
      startAt: new Date(body.startAt),
      endAt: new Date(body.endAt),
    })

    return NextResponse.json({ event: created }, { status: 201 })
  } catch (error) {
    return handleApiError(error)
  }
}
