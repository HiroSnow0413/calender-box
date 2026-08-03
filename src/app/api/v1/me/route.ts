import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { handleApiError, requirePrincipal } from '@/lib/api-response'

export const dynamic = 'force-dynamic'

/** GET /api/v1/me  トークンの持ち主と、そのトークンに付与されたスコープ。 */
export async function GET(request: Request) {
  try {
    const principal = await requirePrincipal(request, 'events:read')
    const user = await prisma.user.findUnique({
      where: { id: principal.id },
      select: { id: true, email: true, displayName: true },
    })
    return NextResponse.json({ user, scopes: principal.scopes })
  } catch (error) {
    return handleApiError(error)
  }
}
