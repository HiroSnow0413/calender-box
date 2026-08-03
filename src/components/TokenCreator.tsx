'use client'

import { useActionState } from 'react'
import { createTokenAction, type TokenFormState } from '@/app/settings/tokens/actions'
import { API_SCOPES, SCOPE_DESCRIPTIONS } from '@/lib/api-scopes'

export function TokenCreator() {
  const [state, formAction, pending] = useActionState(createTokenAction, {} as TokenFormState)

  return (
    <section className="rounded-lg border border-stone-200 bg-white p-4">
      <h2 className="mb-3 font-semibold">新しいトークンを発行</h2>

      {state.createdToken && (
        <div className="mb-4 rounded border-2 border-green-400 bg-green-50 p-3">
          <p className="text-sm font-medium text-green-900">
            トークンを発行しました。この値が表示されるのはこの一度だけです。
          </p>
          <code className="mt-2 block break-all rounded bg-white px-2 py-1 font-mono text-xs">
            {state.createdToken}
          </code>
        </div>
      )}

      <form action={formAction} className="space-y-3">
        <div>
          <label className="field-label" htmlFor="name">
            トークン名
          </label>
          <input
            id="name"
            name="name"
            required
            maxLength={60}
            className="field-input"
            placeholder="例: Claude の MCP クライアント"
          />
        </div>

        <fieldset>
          <legend className="field-label">スコープ</legend>
          <div className="space-y-2">
            {API_SCOPES.map((scope) => (
              <label key={scope} className="flex items-start gap-2 text-sm">
                <input
                  type="checkbox"
                  name="scopes"
                  value={scope}
                  defaultChecked={scope !== 'events:publish'}
                  className="mt-1"
                />
                <span>
                  <code className="font-mono text-xs">{scope}</code>
                  <span className="block text-xs text-stone-600">{SCOPE_DESCRIPTIONS[scope]}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="rounded border border-orange-300 bg-orange-50 p-3 text-xs text-orange-900">
          <p className="font-medium">⚠️ events:publish について</p>
          <p className="mt-1">
            このスコープを付けても、
            <strong>一般公開禁止フラグ（ロック）の解除は API からは行えません</strong>。
            外部ツールが公開できるのは、あなたがこの画面上でロックを解除したイベントだけです。
            ロックが掛かったままのイベントに対しては 409 エラーが返ります。
          </p>
        </div>

        {state.error && (
          <p className="rounded bg-red-50 px-3 py-2 text-sm text-red-700">{state.error}</p>
        )}

        <button type="submit" disabled={pending} className="btn-primary">
          {pending ? '発行中…' : 'トークンを発行'}
        </button>
      </form>
    </section>
  )
}
