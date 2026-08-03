import { NextResponse } from 'next/server'
import { listMyGroups } from '@/lib/groups'
import { handleApiError, requirePrincipal } from '@/lib/api-response'

export const dynamic = 'force-dynamic'

/** GET /api/v1/groups  イベントの共有先として指定できるグループ一覧。 */
export async function GET(request: Request) {
  try {
    const principal = await requirePrincipal(request, 'groups:read')
    const groups = await listMyGroups(principal)

    return NextResponse.json({
      groups: groups.map((g) => ({
        id: g.id,
        name: g.name,
        description: g.description,
        slug: g.slug,
        role: g.members[0]?.role ?? 'MEMBER',
        memberCount: g._count.members,
        publicCalendarEnabled: g.publicCalendarEnabled,
      })),
    })
  } catch (error) {
    return handleApiError(error)
  }
}
