'use server'

import { revalidatePath } from 'next/cache'
import { requireViewer } from '@/lib/session'
import type { Actor } from '@/lib/events'
import { createApiToken, revokeApiToken } from '@/lib/api-tokens'
import { isApiScope, type ApiScope } from '@/lib/api-scopes'

export interface TokenFormState {
  error?: string
  /** 発行直後の生トークン。この一度しか表示されない。 */
  createdToken?: string
}

async function actor(): Promise<Actor> {
  const viewer = await requireViewer()
  return { id: viewer.id, groupIds: viewer.groupIds }
}

export async function createTokenAction(
  _prev: TokenFormState,
  formData: FormData,
): Promise<TokenFormState> {
  try {
    const scopes = formData.getAll('scopes').map(String).filter(isApiScope) as ApiScope[]
    const { raw } = await createApiToken(await actor(), {
      name: String(formData.get('name') ?? ''),
      scopes,
    })
    revalidatePath('/settings/tokens')
    return { createdToken: raw }
  } catch (error) {
    return { error: error instanceof Error ? error.message : 'トークンの発行に失敗しました' }
  }
}

export async function revokeTokenAction(formData: FormData): Promise<void> {
  await revokeApiToken(await actor(), String(formData.get('tokenId') ?? ''))
  revalidatePath('/settings/tokens')
}
