'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { requireViewer } from '@/lib/session'
import {
  createEvent,
  updateEvent,
  deleteEvent,
  setPublic,
  setPublicLock,
  copyEvent,
  subscribeEvent,
  unsubscribeEvent,
  type Actor,
  type EventInput,
} from '@/lib/events'
import { fromLocalInputValue } from '@/lib/calendar'

export interface EventFormState {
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

function parseInput(formData: FormData): EventInput {
  const allDay = formData.get('allDay') === 'on'
  const rawStart = str(formData, 'startAt')
  const rawEnd = str(formData, 'endAt')

  return {
    publicTitle: str(formData, 'publicTitle'),
    publicDescription: str(formData, 'publicDescription') || null,
    publicLocation: str(formData, 'publicLocation') || null,
    groupNote: str(formData, 'groupNote') || null,
    groupLocation: str(formData, 'groupLocation') || null,
    privateMemo: str(formData, 'privateMemo') || null,
    startAt: fromLocalInputValue(rawStart),
    endAt: fromLocalInputValue(rawEnd || rawStart),
    allDay,
    groupIds: formData.getAll('groupIds').map(String).filter(Boolean),
  }
}

function message(error: unknown): string {
  return error instanceof Error ? error.message : '処理に失敗しました'
}

export async function createEventAction(
  _prev: EventFormState,
  formData: FormData,
): Promise<EventFormState> {
  let id: string
  try {
    const created = await createEvent(await actor(), parseInput(formData))
    id = created.id
  } catch (error) {
    return { error: message(error) }
  }
  revalidatePath('/calendar')
  redirect(`/events/${id}`)
}

export async function updateEventAction(
  _prev: EventFormState,
  formData: FormData,
): Promise<EventFormState> {
  const id = str(formData, 'eventId')
  try {
    await updateEvent(await actor(), id, parseInput(formData))
  } catch (error) {
    return { error: message(error) }
  }
  revalidatePath('/calendar')
  redirect(`/events/${id}`)
}

export async function deleteEventAction(formData: FormData): Promise<void> {
  await deleteEvent(await actor(), str(formData, 'eventId'))
  revalidatePath('/calendar')
  redirect('/calendar')
}

/** 一般公開禁止フラグの切り替え。Web UI からのみ呼ばれる。 */
export async function setPublicLockAction(formData: FormData): Promise<void> {
  const id = str(formData, 'eventId')
  await setPublicLock(await actor(), id, formData.get('locked') === 'true')
  revalidatePath(`/events/${id}`)
}

export async function setPublicAction(formData: FormData): Promise<void> {
  const id = str(formData, 'eventId')
  await setPublic(await actor(), id, formData.get('isPublic') === 'true')
  revalidatePath(`/events/${id}`)
  revalidatePath('/discover')
}

export async function copyEventAction(formData: FormData): Promise<void> {
  const created = await copyEvent(await actor(), str(formData, 'eventId'))
  revalidatePath('/calendar')
  redirect(`/events/${created.id}?copied=1`)
}

export async function subscribeAction(formData: FormData): Promise<void> {
  const id = str(formData, 'eventId')
  await subscribeEvent(await actor(), id)
  revalidatePath('/calendar')
  revalidatePath(`/events/${id}`)
}

export async function unsubscribeAction(formData: FormData): Promise<void> {
  const id = str(formData, 'eventId')
  await unsubscribeEvent(await actor(), id)
  revalidatePath('/calendar')
  revalidatePath(`/events/${id}`)
}
