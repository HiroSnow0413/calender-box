import { auth } from '@/auth'
import { prisma } from '@/lib/prisma'

export interface Viewer {
  id: string
  email: string
  displayName: string
  /** 所属しているグループの ID 一覧。可視性判定に使う。 */
  groupIds: string[]
}

/** ログイン中のユーザーと所属グループを取得する。未ログインなら null。 */
export async function getViewer(): Promise<Viewer | null> {
  const session = await auth()
  const userId = session?.user?.id
  if (!userId) return null

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      email: true,
      displayName: true,
      memberships: { select: { groupId: true } },
    },
  })
  if (!user) return null

  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    groupIds: user.memberships.map((m) => m.groupId),
  }
}

/** ログイン必須のサーバー処理で使う。未ログインなら例外。 */
export async function requireViewer(): Promise<Viewer> {
  const viewer = await getViewer()
  if (!viewer) throw new Error('UNAUTHORIZED')
  return viewer
}

/** 指定ユーザーの所属グループ ID を引く。 */
export async function getGroupIdsForUser(userId: string): Promise<string[]> {
  const rows = await prisma.groupMember.findMany({
    where: { userId },
    select: { groupId: true },
  })
  return rows.map((r) => r.groupId)
}
