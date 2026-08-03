'use client'

import Link from 'next/link'
import { useActionState } from 'react'
import { createGroupAction, type GroupFormState } from '../actions'

export default function NewGroupPage() {
  const [state, formAction, pending] = useActionState(createGroupAction, {} as GroupFormState)

  return (
    <div className="mx-auto max-w-lg space-y-4">
      <h1 className="text-xl font-bold">グループを作成</h1>
      <form action={formAction} className="space-y-4 rounded-lg border border-stone-200 bg-white p-4">
        <div>
          <label className="field-label" htmlFor="name">
            グループ名 <span className="text-red-600">*</span>
          </label>
          <input id="name" name="name" required maxLength={60} className="field-input" />
        </div>
        <div>
          <label className="field-label" htmlFor="description">
            説明
          </label>
          <textarea id="description" name="description" rows={2} className="field-input" />
        </div>
        <div>
          <label className="field-label" htmlFor="slug">
            公開URL（任意）
          </label>
          <div className="flex items-center gap-1 text-sm">
            <span className="text-stone-500">/g/</span>
            <input
              id="slug"
              name="slug"
              className="field-input"
              placeholder="my-group"
              pattern="[a-zA-Z0-9\-]{3,32}"
            />
          </div>
          <p className="mt-1 text-xs text-stone-500">
            グループの一般公開カレンダーのURLです。半角英数字とハイフン3〜32文字。空欄なら自動生成します。
            公開カレンダーは作成後の設定でONにするまで使われません。
          </p>
        </div>

        {state.error && (
          <p className="rounded bg-red-50 px-3 py-2 text-sm text-red-700">{state.error}</p>
        )}

        <div className="flex gap-2">
          <button type="submit" disabled={pending} className="btn-primary">
            {pending ? '作成中…' : '作成する'}
          </button>
          <Link href="/groups" className="btn-secondary">
            キャンセル
          </Link>
        </div>
      </form>
    </div>
  )
}
