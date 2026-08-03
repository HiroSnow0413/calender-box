'use client'

import Link from 'next/link'
import { useActionState } from 'react'
import { loginAction, type AuthFormState } from '../actions'

const initialState: AuthFormState = {}

export default function LoginPage() {
  const [state, formAction, pending] = useActionState(loginAction, initialState)

  return (
    <div className="mx-auto max-w-sm">
      <h1 className="mb-6 text-xl font-bold">ログイン</h1>
      <form action={formAction} className="space-y-4">
        <div>
          <label className="field-label" htmlFor="email">
            メールアドレス
          </label>
          <input id="email" name="email" type="email" required className="field-input" />
        </div>
        <div>
          <label className="field-label" htmlFor="password">
            パスワード
          </label>
          <input
            id="password"
            name="password"
            type="password"
            required
            className="field-input"
          />
        </div>
        {state.error && (
          <p className="rounded bg-red-50 px-3 py-2 text-sm text-red-700">{state.error}</p>
        )}
        <button type="submit" disabled={pending} className="btn-primary w-full">
          {pending ? '確認中…' : 'ログイン'}
        </button>
      </form>
      <p className="mt-4 text-sm text-stone-600">
        アカウントをお持ちでない方は{' '}
        <Link href="/signup" className="underline">
          新規登録
        </Link>
      </p>
    </div>
  )
}
