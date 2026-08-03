import { NextResponse } from 'next/server'
import { z } from 'zod'
import { setPublic } from '@/lib/events'
import { handleApiError, requirePrincipal } from '@/lib/api-response'

export const dynamic = 'force-dynamic'

const schema = z.object({ isPublic: z.boolean() })

/**
 * POST /api/v1/events/[id]/publish
 *
 * 一般公開を ON / OFF する。
 *
 * 重要: **一般公開禁止フラグ（ロック）の解除は、この API では絶対にできない。**
 * ロックの解除は Web UI にログインした本人の操作に限定している。
 * したがって外部ツールや AI エージェントが単独でイベントを一般公開することはなく、
 * 「人がロックを外したイベントだけを公開できる」という関係になる。
 * ロック中に呼ばれた場合は 409 public_locked を返す。
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const principal = await requirePrincipal(request, 'events:publish')
    const { id } = await params
    const { isPublic } = schema.parse(await request.json())

    const event = await setPublic(principal, id, isPublic)
    return NextResponse.json({ event })
  } catch (error) {
    return handleApiError(error)
  }
}
