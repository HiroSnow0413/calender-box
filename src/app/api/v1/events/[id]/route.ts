import { NextResponse } from 'next/server'
import { z } from 'zod'
import { deleteEvent, getEventForViewer, updateEvent } from '@/lib/events'
import { handleApiError, requirePrincipal } from '@/lib/api-response'

export const dynamic = 'force-dynamic'

const updateSchema = z.object({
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

type Params = { params: Promise<{ id: string }> }

export async function GET(request: Request, { params }: Params) {
  try {
    const principal = await requirePrincipal(request, 'events:read')
    const { id } = await params
    return NextResponse.json({ event: await getEventForViewer(id, principal) })
  } catch (error) {
    return handleApiError(error)
  }
}

/**
 * PATCH /api/v1/events/[id]
 * 内容と共有先グループを更新する。isPublic はここでは変更できない（/publish を使う）。
 */
export async function PATCH(request: Request, { params }: Params) {
  try {
    const principal = await requirePrincipal(request, 'events:write')
    const { id } = await params
    const body = updateSchema.parse(await request.json())

    const updated = await updateEvent(principal, id, {
      ...body,
      startAt: new Date(body.startAt),
      endAt: new Date(body.endAt),
    })

    return NextResponse.json({ event: updated })
  } catch (error) {
    return handleApiError(error)
  }
}

export async function DELETE(request: Request, { params }: Params) {
  try {
    const principal = await requirePrincipal(request, 'events:write')
    const { id } = await params
    await deleteEvent(principal, id)
    return new NextResponse(null, { status: 204 })
  } catch (error) {
    return handleApiError(error)
  }
}
