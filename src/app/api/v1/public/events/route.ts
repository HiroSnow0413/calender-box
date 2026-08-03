import { NextResponse } from 'next/server'
import { listPublicEvents } from '@/lib/events'
import { handleApiError, parseDate } from '@/lib/api-response'

export const dynamic = 'force-dynamic'

/**
 * GET /api/v1/public/events
 * 認証不要。一般公開されたイベントの公開欄だけを返す。
 */
export async function GET(request: Request) {
  try {
    const url = new URL(request.url)
    const events = await listPublicEvents({
      query: url.searchParams.get('q') ?? undefined,
      groupSlug: url.searchParams.get('group') ?? undefined,
      from: parseDate(url.searchParams.get('from'), new Date()),
      take: Math.min(Number(url.searchParams.get('limit') ?? 100) || 100, 200),
    })
    return NextResponse.json({ events })
  } catch (error) {
    return handleApiError(error)
  }
}
