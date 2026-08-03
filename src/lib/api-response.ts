import { NextResponse } from 'next/server'
import { ZodError } from 'zod'
import { authenticateApiToken, type ApiPrincipal } from '@/lib/api-tokens'
import type { ApiScope } from '@/lib/api-scopes'
import { ForbiddenError, NotFoundError, ValidationError } from '@/lib/events'
import { PublicLockedError } from '@/lib/visibility'

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

export function apiError(status: number, code: string, message: string) {
  return NextResponse.json({ error: { code, message } }, { status })
}

/**
 * Bearer トークンを検証し、必要なスコープを持っているか確かめる。
 * 満たさない場合は ApiError を投げる。
 */
export async function requirePrincipal(
  request: Request,
  scope: ApiScope,
): Promise<ApiPrincipal> {
  const principal = await authenticateApiToken(request.headers.get('authorization'))
  if (!principal) {
    throw new ApiError(401, 'unauthorized', 'Authorization: Bearer <token> が必要です')
  }
  if (!principal.scopes.includes(scope)) {
    throw new ApiError(
      403,
      'insufficient_scope',
      `このトークンには ${scope} スコープがありません`,
    )
  }
  return principal
}

/** ルートハンドラの例外を JSON エラーに変換する。 */
export function handleApiError(error: unknown) {
  if (error instanceof ApiError) return apiError(error.status, error.code, error.message)

  if (error instanceof ZodError) {
    const first = error.issues[0]
    return apiError(
      400,
      'invalid_request',
      `${first.path.join('.') || 'body'}: ${first.message}`,
    )
  }

  if (error instanceof SyntaxError) {
    return apiError(400, 'invalid_request', 'リクエストボディが JSON として解釈できません')
  }

  // 閲覧権限がない場合も 404。403 だと存在自体が漏れるため。
  if (error instanceof NotFoundError) return apiError(404, 'not_found', error.message)
  if (error instanceof ForbiddenError) return apiError(403, 'forbidden', error.message)
  if (error instanceof ValidationError) return apiError(400, 'invalid_request', error.message)
  if (error instanceof PublicLockedError) return apiError(409, 'public_locked', error.message)

  console.error('[api] unexpected error', error)
  return apiError(500, 'internal_error', 'サーバー内部エラーが発生しました')
}

export function parseDate(value: string | null, fallback: Date): Date {
  if (!value) return fallback
  const d = new Date(value)
  return Number.isNaN(d.getTime()) ? fallback : d
}
