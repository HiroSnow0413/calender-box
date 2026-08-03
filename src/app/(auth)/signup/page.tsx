'use client'

import Link from 'next/link'
import { useActionState } from 'react'
import { signupAction, type AuthFormState } from '../actions'

const initialState: AuthFormState = {}

export default function SignupPage() {
  const [state, formAction, pending] = useActionState(signupAction, initialState)

  return (
    <div className="mx-auto max-w-sm">
      <h1 className="mb-6 text-xl font-bold">新規登録</h1>
      <form action={formAction} className="space-y-4">
        <div>
          <label className="field-label" htmlFor="displayName">
            表示名
          </label>
          <input id="displayName" name="displayName" required className="field-input" />
          <p className="mt-1 text-xs text-stone-500">
            イベントを共有・公開したときに、作成者として表示されます。
          </p>
        </div>
        <div>
          <label className="field-label" htmlFor="email">
            メールアドレス
          </label>
          <input id="email" name="email" type="email" required className="field-input" />
        </div>
        <div>
          <label className="field-label" htmlFor="password">
            パスワード（8文字以上）
          </label>
          <input
            id="password"
            name="password"
            type="password"
            required
            minLength={8}
            className="field-input"
          />
        </div>
        {state.error && (
          <p className="rounded bg-red-50 px-3 py-2 text-sm text-red-700">{state.error}</p>
        )}
        <button type="submit" disabled={pending} className="btn-primary w-full">
          {pending ? '登録中…' : '登録する'}
        </button>
      </form>
      <p className="mt-4 text-sm text-stone-600">
        既にアカウントをお持ちの方は{' '}
        <Link href="/login" className="underline">
          ログイン
        </Link>
      </p>
    </div>
  )
}
