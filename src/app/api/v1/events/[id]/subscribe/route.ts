import { NextResponse } from 'next/server'
import { subscribeEvent, unsubscribeEvent } from '@/lib/events'
import { handleApiError, requirePrincipal } from '@/lib/api-response'

export const dynamic = 'force-dynamic'

type Params = { params: Promise<{ id: string }> }

/** POST /api/v1/events/[id]/subscribe  参照インポート（元イベントに追従）。 */
export async function POST(request: Request, { params }: Params) {
  try {
    const principal = await requirePrincipal(request, 'events:write')
    const { id } = await params
    await subscribeEvent(principal, id)
    return NextResponse.json({ subscribed: true })
  } catch (error) {
    return handleApiError(error)
  }
}

export async function DELETE(request: Request, { params }: Params) {
  try {
    const principal = await requirePrincipal(request, 'events:write')
    const { id } = await params
    await unsubscribeEvent(principal, id)
    return new NextResponse(null, { status: 204 })
  } catch (error) {
    return handleApiError(error)
  }
}
