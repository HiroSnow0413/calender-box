'use server'

import { redirect } from 'next/navigation'
import { AuthError } from 'next-auth'
import bcrypt from 'bcryptjs'
import { z } from 'zod'
import { signIn } from '@/auth'
import { prisma } from '@/lib/prisma'

export interface AuthFormState {
  error?: string
}

const signupSchema = z.object({
  displayName: z.string().trim().min(1, '表示名を入力してください').max(50),
  email: z.string().email('メールアドレスの形式が正しくありません'),
  password: z.string().min(8, 'パスワードは8文字以上にしてください').max(200),
})

export async function signupAction(
  _prev: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const parsed = signupSchema.safeParse({
    displayName: formData.get('displayName'),
    email: formData.get('email'),
    password: formData.get('password'),
  })
  if (!parsed.success) {
    return { error: parsed.error.issues[0].message }
  }

  const email = parsed.data.email.toLowerCase()
  const existing = await prisma.user.findUnique({ where: { email } })
  if (existing) {
    return { error: 'このメールアドレスは既に登録されています' }
  }

  await prisma.user.create({
    data: {
      email,
      displayName: parsed.data.displayName,
      passwordHash: await bcrypt.hash(parsed.data.password, 10),
    },
  })

  await signIn('credentials', {
    email,
    password: parsed.data.password,
    redirectTo: '/calendar',
  })

  redirect('/calendar')
}

export async function loginAction(
  _prev: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  try {
    await signIn('credentials', {
      email: String(formData.get('email') ?? '').toLowerCase(),
      password: String(formData.get('password') ?? ''),
      redirectTo: '/calendar',
    })
  } catch (error) {
    if (error instanceof AuthError) {
      return { error: 'メールアドレスまたはパスワードが正しくありません' }
    }
    throw error
  }
  return {}
}
