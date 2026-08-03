import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { prisma } from '@/lib/prisma'
import { ForbiddenError, NotFoundError, ValidationError, type Actor } from '@/lib/events'
import { isApiScope, type ApiScope } from '@/lib/api-scopes'

export { API_SCOPES, SCOPE_DESCRIPTIONS, isApiScope, type ApiScope } from '@/lib/api-scopes'

const TOKEN_PREFIX = 'cbx_'

function hashToken(raw: string): string {
  return createHash('sha256').update(raw).digest('hex')
}

/**
 * トークンを発行する。生の値はこの戻り値でしか手に入らない（DB にはハッシュのみ）。
 */
export async function createApiToken(
  actor: Actor,
  input: { name: string; scopes: ApiScope[]; expiresInDays?: number },
): Promise<{ raw: string; id: string; prefix: string }> {
  const name = input.name.trim()
  if (!name) throw new ValidationError('トークン名を入力してください')
  if (input.scopes.length === 0) throw new ValidationError('スコープを1つ以上選んでください')

  const raw = `${TOKEN_PREFIX}${randomBytes(32).toString('base64url')}`
  const prefix = raw.slice(0, 12)

  const token = await prisma.apiToken.create({
    data: {
      userId: actor.id,
      name,
      tokenHash: hashToken(raw),
      prefix,
      scopes: input.scopes,
      expiresAt: input.expiresInDays
        ? new Date(Date.now() + input.expiresInDays * 24 * 60 * 60 * 1000)
        : null,
    },
  })

  return { raw, id: token.id, prefix }
}

export async function listApiTokens(actor: Actor) {
  return prisma.apiToken.findMany({
    where: { userId: actor.id, revokedAt: null },
    orderBy: { createdAt: 'desc' },
  })
}

export async function revokeApiToken(actor: Actor, tokenId: string): Promise<void> {
  const token = await prisma.apiToken.findUnique({ where: { id: tokenId } })
  if (!token) throw new NotFoundError()
  if (token.userId !== actor.id) throw new ForbiddenError()

  await prisma.apiToken.update({ where: { id: tokenId }, data: { revokedAt: new Date() } })
}

export interface ApiPrincipal extends Actor {
  scopes: ApiScope[]
  tokenId: string
}

/**
 * Authorization: Bearer <token> を検証する。
 * 有効なら principal を返し、そうでなければ null。
 */
export async function authenticateApiToken(
  authorizationHeader: string | null,
): Promise<ApiPrincipal | null> {
  if (!authorizationHeader?.startsWith('Bearer ')) return null

  const raw = authorizationHeader.slice('Bearer '.length).trim()
  if (!raw.startsWith(TOKEN_PREFIX)) return null

  const token = await prisma.apiToken.findUnique({
    where: { tokenHash: hashToken(raw) },
    include: { user: { select: { id: true, memberships: { select: { groupId: true } } } } },
  })
  if (!token) return null

  // findUnique はハッシュ一致で引いているが、比較経路を定数時間にしておく
  const expected = Buffer.from(token.tokenHash, 'hex')
  const actual = Buffer.from(hashToken(raw), 'hex')
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null

  if (token.revokedAt) return null
  if (token.expiresAt && token.expiresAt < new Date()) return null

  // 最終利用日時の更新は認証結果を左右しないので待たない
  void prisma.apiToken
    .update({ where: { id: token.id }, data: { lastUsedAt: new Date() } })
    .catch(() => {})

  return {
    id: token.user.id,
    groupIds: token.user.memberships.map((m) => m.groupId),
    scopes: token.scopes.filter(isApiScope),
    tokenId: token.id,
  }
}
