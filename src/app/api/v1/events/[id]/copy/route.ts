import { NextResponse } from 'next/server'
import { copyEvent } from '@/lib/events'
import { handleApiError, requirePrincipal } from '@/lib/api-response'

export const dynamic = 'force-dynamic'

/**
 * POST /api/v1/events/[id]/copy
 * 公開欄と日時だけを引き継いだ自分のイベントを作る。
 * 作られるイベントは「自分のみ・ロックON」から始まる。
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const principal = await requirePrincipal(request, 'events:write')
    const { id } = await params
    const event = await copyEvent(principal, id)
    return NextResponse.json({ event }, { status: 201 })
  } catch (error) {
    return handleApiError(error)
  }
}
