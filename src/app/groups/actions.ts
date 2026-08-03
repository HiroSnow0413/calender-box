'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { GroupRole } from '@prisma/client'
import { requireViewer } from '@/lib/session'
import type { Actor } from '@/lib/events'
import {
  acceptInvite,
  changeMemberRole,
  createGroup,
  createInvite,
  removeMember,
  revokeInvite,
  updateGroupSettings,
} from '@/lib/groups'

export interface GroupFormState {
  error?: string
}

async function actor(): Promise<Actor> {
  const viewer = await requireViewer()
  return { id: viewer.id, groupIds: viewer.groupIds }
}

function str(formData: FormData, key: string): string {
  const v = formData.get(key)
  return typeof v === 'string' ? v.trim() : ''
}

function message(error: unknown): string {
  return error instanceof Error ? error.message : '処理に失敗しました'
}

export async function createGroupAction(
  _prev: GroupFormState,
  formData: FormData,
): Promise<GroupFormState> {
  let id: string
  try {
    const group = await createGroup(await actor(), {
      name: str(formData, 'name'),
      description: str(formData, 'description') || null,
      slug: str(formData, 'slug') || undefined,
    })
    id = group.id
  } catch (error) {
    return { error: message(error) }
  }
  revalidatePath('/groups')
  redirect(`/groups/${id}`)
}

export async function updateGroupAction(formData: FormData): Promise<void> {
  const groupId = str(formData, 'groupId')
  await updateGroupSettings(await actor(), groupId, {
    name: str(formData, 'name'),
    description: str(formData, 'description') || null,
    publicCalendarEnabled: formData.get('publicCalendarEnabled') === 'on',
  })
  revalidatePath(`/groups/${groupId}`)
}

export async function createInviteAction(formData: FormData): Promise<void> {
  const groupId = str(formData, 'groupId')
  await createInvite(await actor(), groupId)
  revalidatePath(`/groups/${groupId}`)
}

export async function revokeInviteAction(formData: FormData): Promise<void> {
  const groupId = str(formData, 'groupId')
  await revokeInvite(await actor(), str(formData, 'inviteId'))
  revalidatePath(`/groups/${groupId}`)
}

export async function acceptInviteAction(formData: FormData): Promise<void> {
  const group = await acceptInvite(await actor(), str(formData, 'token'))
  revalidatePath('/groups')
  revalidatePath('/calendar')
  redirect(`/groups/${group.id}`)
}

export async function removeMemberAction(formData: FormData): Promise<void> {
  const groupId = str(formData, 'groupId')
  const targetUserId = str(formData, 'userId')
  const me = await actor()
  await removeMember(me, groupId, targetUserId)

  if (targetUserId === me.id) {
    revalidatePath('/groups')
    redirect('/groups')
  }
  revalidatePath(`/groups/${groupId}`)
}

export async function changeRoleAction(formData: FormData): Promise<void> {
  const groupId = str(formData, 'groupId')
  const role = str(formData, 'role')
  if (role !== 'OWNER' && role !== 'ADMIN' && role !== 'MEMBER') return

  await changeMemberRole(await actor(), groupId, str(formData, 'userId'), role as GroupRole)
  revalidatePath(`/groups/${groupId}`)
}
