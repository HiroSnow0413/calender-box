import { randomBytes } from 'node:crypto'
import { GroupRole } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { ForbiddenError, NotFoundError, ValidationError, type Actor } from '@/lib/events'

const SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{1,30}[a-z0-9])$/

function normalizeSlug(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
}

/** グループ名から公開URL用のスラッグ候補を作る。日本語名でも必ず有効な値になる。 */
export function suggestSlug(name: string): string {
  const base = normalizeSlug(name)
  if (SLUG_RE.test(base)) return base
  return `g-${randomBytes(4).toString('hex')}`
}

export async function listMyGroups(actor: Actor) {
  return prisma.group.findMany({
    where: { members: { some: { userId: actor.id } } },
    include: {
      members: { where: { userId: actor.id }, select: { role: true } },
      _count: { select: { members: true } },
    },
    orderBy: { createdAt: 'asc' },
  })
}

export async function createGroup(
  actor: Actor,
  input: { name: string; description?: string | null; slug?: string },
) {
  const name = input.name.trim()
  if (!name) throw new ValidationError('グループ名を入力してください')

  const slug = input.slug ? normalizeSlug(input.slug) : suggestSlug(name)
  if (!SLUG_RE.test(slug)) {
    throw new ValidationError(
      '公開URLは半角英数字とハイフン3〜32文字で指定してください（先頭と末尾は英数字）',
    )
  }
  if (await prisma.group.findUnique({ where: { slug } })) {
    throw new ValidationError('この公開URLは既に使われています')
  }

  return prisma.group.create({
    data: {
      name,
      description: input.description || null,
      slug,
      members: { create: { userId: actor.id, role: GroupRole.OWNER } },
    },
  })
}

/** メンバーとしてグループを取得する。非メンバーには存在を明かさない。 */
export async function getGroupForMember(actor: Actor, groupId: string) {
  const group = await prisma.group.findUnique({
    where: { id: groupId },
    include: {
      members: {
        include: { user: { select: { id: true, displayName: true, email: true } } },
        orderBy: { joinedAt: 'asc' },
      },
      invites: { where: { revokedAt: null }, orderBy: { createdAt: 'desc' } },
    },
  })
  if (!group) throw new NotFoundError()

  const me = group.members.find((m) => m.userId === actor.id)
  if (!me) throw new NotFoundError()

  return { group, myRole: me.role }
}

function assertAdmin(role: GroupRole): void {
  if (role !== GroupRole.OWNER && role !== GroupRole.ADMIN) {
    throw new ForbiddenError('この操作はグループの管理者のみ実行できます')
  }
}

export async function updateGroupSettings(
  actor: Actor,
  groupId: string,
  input: { name?: string; description?: string | null; publicCalendarEnabled?: boolean },
) {
  const { myRole } = await getGroupForMember(actor, groupId)
  assertAdmin(myRole)

  return prisma.group.update({
    where: { id: groupId },
    data: {
      ...(input.name !== undefined ? { name: input.name.trim() } : {}),
      ...(input.description !== undefined ? { description: input.description || null } : {}),
      ...(input.publicCalendarEnabled !== undefined
        ? { publicCalendarEnabled: input.publicCalendarEnabled }
        : {}),
    },
  })
}

// ---------------------------------------------------------------------------
// 招待
// ---------------------------------------------------------------------------

const INVITE_TTL_DAYS = 14

export async function createInvite(actor: Actor, groupId: string, maxUses?: number) {
  const { myRole } = await getGroupForMember(actor, groupId)
  assertAdmin(myRole)

  const expiresAt = new Date(Date.now() + INVITE_TTL_DAYS * 24 * 60 * 60 * 1000)

  return prisma.groupInvite.create({
    data: {
      groupId,
      token: randomBytes(24).toString('base64url'),
      createdById: actor.id,
      expiresAt,
      maxUses: maxUses ?? null,
    },
  })
}

export async function revokeInvite(actor: Actor, inviteId: string) {
  const invite = await prisma.groupInvite.findUnique({ where: { id: inviteId } })
  if (!invite) throw new NotFoundError()

  const { myRole } = await getGroupForMember(actor, invite.groupId)
  assertAdmin(myRole)

  await prisma.groupInvite.update({ where: { id: inviteId }, data: { revokedAt: new Date() } })
}

export async function previewInvite(token: string) {
  const invite = await prisma.groupInvite.findUnique({
    where: { token },
    include: { group: { select: { id: true, name: true, description: true } } },
  })
  if (!invite) return null
  if (invite.revokedAt || invite.expiresAt < new Date()) return null
  if (invite.maxUses !== null && invite.usedCount >= invite.maxUses) return null
  return invite
}

export async function acceptInvite(actor: Actor, token: string) {
  const invite = await previewInvite(token)
  if (!invite) throw new ValidationError('この招待リンクは無効か、有効期限が切れています')

  const already = await prisma.groupMember.findUnique({
    where: { groupId_userId: { groupId: invite.groupId, userId: actor.id } },
  })
  if (already) return invite.group

  await prisma.$transaction([
    prisma.groupMember.create({
      data: { groupId: invite.groupId, userId: actor.id, role: GroupRole.MEMBER },
    }),
    prisma.groupInvite.update({
      where: { id: invite.id },
      data: { usedCount: { increment: 1 } },
    }),
  ])

  return invite.group
}

// ---------------------------------------------------------------------------
// メンバー管理
// ---------------------------------------------------------------------------

export async function removeMember(actor: Actor, groupId: string, targetUserId: string) {
  const { group, myRole } = await getGroupForMember(actor, groupId)

  // 自分から抜けるのは誰でもできる
  if (targetUserId !== actor.id) assertAdmin(myRole)

  const target = group.members.find((m) => m.userId === targetUserId)
  if (!target) throw new NotFoundError()

  if (target.role === GroupRole.OWNER) {
    const ownerCount = group.members.filter((m) => m.role === GroupRole.OWNER).length
    if (ownerCount <= 1) {
      throw new ValidationError('最後のオーナーは退出できません。先に別のオーナーを指定してください')
    }
  }

  await prisma.groupMember.delete({
    where: { groupId_userId: { groupId, userId: targetUserId } },
  })
}

export async function changeMemberRole(
  actor: Actor,
  groupId: string,
  targetUserId: string,
  role: GroupRole,
) {
  const { myRole } = await getGroupForMember(actor, groupId)
  if (myRole !== GroupRole.OWNER) {
    throw new ForbiddenError('権限の変更はグループのオーナーのみ実行できます')
  }

  await prisma.groupMember.update({
    where: { groupId_userId: { groupId, userId: targetUserId } },
    data: { role },
  })
}

/** /g/[slug] の一般公開カレンダー用。公開が無効なグループは null。 */
export async function getPublicGroupBySlug(slug: string) {
  return prisma.group.findFirst({
    where: { slug, publicCalendarEnabled: true },
    select: { id: true, name: true, description: true, slug: true },
  })
}

export const GROUP_ROLE_TEXT: Record<GroupRole, string> = {
  OWNER: 'オーナー',
  ADMIN: '管理者',
  MEMBER: 'メンバー',
}
