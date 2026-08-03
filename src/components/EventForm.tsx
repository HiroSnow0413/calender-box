'use client'

import Link from 'next/link'
import { useActionState, useState } from 'react'
import type { EventFormState } from '@/app/events/actions'

export interface EventFormValues {
  id?: string
  publicTitle: string
  publicDescription: string
  publicLocation: string
  groupNote: string
  groupLocation: string
  privateMemo: string
  startAt: string
  endAt: string
  allDay: boolean
  groupIds: string[]
}

export interface GroupOption {
  id: string
  name: string
}

/**
 * イベント編集フォーム。
 *
 * 入力欄をスコープごとに「物理的に」3つのセクションへ分ける。
 * どこに書いた内容が誰に見えるのかを、書く前に分かるようにするのが目的。
 */
export function EventForm({
  action,
  initial,
  groups,
  submitLabel,
}: {
  action: (prev: EventFormState, formData: FormData) => Promise<EventFormState>
  initial: EventFormValues
  groups: GroupOption[]
  submitLabel: string
}) {
  const [state, formAction, pending] = useActionState(action, {} as EventFormState)
  const [allDay, setAllDay] = useState(initial.allDay)
  const [selectedGroups, setSelectedGroups] = useState<string[]>(initial.groupIds)

  function toggleGroup(id: string) {
    setSelectedGroups((prev) =>
      prev.includes(id) ? prev.filter((g) => g !== id) : [...prev, id],
    )
  }

  return (
    <form action={formAction} className="space-y-5">
      {initial.id && <input type="hidden" name="eventId" value={initial.id} />}

      {/* ---------------- 日時 ---------------- */}
      <section className="rounded-lg border border-stone-200 bg-white p-4">
        <h2 className="mb-3 font-semibold">日時</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="field-label" htmlFor="startAt">
              開始
            </label>
            <input
              id="startAt"
              name="startAt"
              type="datetime-local"
              required
              defaultValue={initial.startAt}
              className="field-input"
            />
          </div>
          <div>
            <label className="field-label" htmlFor="endAt">
              終了
            </label>
            <input
              id="endAt"
              name="endAt"
              type="datetime-local"
              required
              defaultValue={initial.endAt}
              className="field-input"
            />
          </div>
        </div>
        <label className="mt-3 flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            name="allDay"
            checked={allDay}
            onChange={(e) => setAllDay(e.target.checked)}
          />
          終日
        </label>
      </section>

      {/* ---------------- 🌐 公開欄 ---------------- */}
      <section className="scope-section scope-section--public">
        <div className="mb-1 flex items-baseline gap-2">
          <h2 className="font-semibold text-orange-900">🌐 公開欄</h2>
          <span className="text-xs text-orange-800">一般公開すると誰でも見られます</span>
        </div>
        <p className="mb-3 text-xs text-orange-800">
          一般公開したときに外部へ出てよい内容だけをここに書いてください。
        </p>
        <div className="space-y-3">
          <div>
            <label className="field-label" htmlFor="publicTitle">
              イベント名 <span className="text-red-600">*</span>
            </label>
            <input
              id="publicTitle"
              name="publicTitle"
              required
              maxLength={120}
              defaultValue={initial.publicTitle}
              className="field-input"
              placeholder="例: 夏の野外ライブ 2026"
            />
          </div>
          <div>
            <label className="field-label" htmlFor="publicLocation">
              会場・場所
            </label>
            <input
              id="publicLocation"
              name="publicLocation"
              maxLength={200}
              defaultValue={initial.publicLocation}
              className="field-input"
              placeholder="例: 東京ドーム"
            />
          </div>
          <div>
            <label className="field-label" htmlFor="publicDescription">
              説明
            </label>
            <textarea
              id="publicDescription"
              name="publicDescription"
              rows={3}
              defaultValue={initial.publicDescription}
              className="field-input"
              placeholder="開場時間、チケット情報など"
            />
          </div>
        </div>
      </section>

      {/* ---------------- 👥 グループ欄 ---------------- */}
      <section className="scope-section scope-section--group">
        <div className="mb-1 flex items-baseline gap-2">
          <h2 className="font-semibold text-blue-900">👥 グループ欄</h2>
          <span className="text-xs text-blue-800">共有したグループのメンバーだけ</span>
        </div>
        <p className="mb-3 text-xs text-blue-800">
          ここに書いた内容は、<strong>このイベントを一般公開しても外部には出ません</strong>。
          サーバー側で公開レスポンスから除外されます。
        </p>

        <div className="mb-3">
          <span className="field-label">共有するグループ</span>
          {groups.length === 0 ? (
            <p className="text-sm text-blue-900">
              まだグループがありません。{' '}
              <Link href="/groups/new" className="underline">
                グループを作成
              </Link>
              すると、ここから共有先を選べます。
            </p>
          ) : (
            <div className="space-y-1">
              {groups.map((g) => (
                <label key={g.id} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    name="groupIds"
                    value={g.id}
                    checked={selectedGroups.includes(g.id)}
                    onChange={() => toggleGroup(g.id)}
                  />
                  {g.name}
                </label>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-3">
          <div>
            <label className="field-label" htmlFor="groupLocation">
              集合場所（グループ限定）
            </label>
            <input
              id="groupLocation"
              name="groupLocation"
              maxLength={200}
              defaultValue={initial.groupLocation}
              className="field-input"
              placeholder="例: 22番ゲート前 17:30 集合"
            />
          </div>
          <div>
            <label className="field-label" htmlFor="groupNote">
              連絡事項（グループ限定）
            </label>
            <textarea
              id="groupNote"
              name="groupNote"
              rows={3}
              defaultValue={initial.groupNote}
              className="field-input"
              placeholder="持ち物、当日の連絡先など"
            />
          </div>
        </div>
      </section>

      {/* ---------------- 🔒 非公開欄 ---------------- */}
      <section className="scope-section scope-section--private">
        <div className="mb-1 flex items-baseline gap-2">
          <h2 className="font-semibold text-stone-800">🔒 非公開欄</h2>
          <span className="text-xs text-stone-600">あなただけ</span>
        </div>
        <p className="mb-3 text-xs text-stone-600">
          グループのメンバーにも表示されません。
        </p>
        <label className="field-label" htmlFor="privateMemo">
          自分用メモ
        </label>
        <textarea
          id="privateMemo"
          name="privateMemo"
          rows={3}
          defaultValue={initial.privateMemo}
          className="field-input"
          placeholder="個人的な覚え書き"
        />
      </section>

      <p className="rounded border border-stone-200 bg-white px-3 py-2 text-xs text-stone-600">
        ℹ️ 作成したイベントには<strong>一般公開禁止フラグ</strong>
        が付きます。一般公開したい場合は、作成後に詳細画面でロックを解除してください。
      </p>

      {state.error && (
        <p className="rounded bg-red-50 px-3 py-2 text-sm text-red-700">{state.error}</p>
      )}

      <div className="flex gap-2">
        <button type="submit" disabled={pending} className="btn-primary">
          {pending ? '保存中…' : submitLabel}
        </button>
        <Link href={initial.id ? `/events/${initial.id}` : '/calendar'} className="btn-secondary">
          キャンセル
        </Link>
      </div>
    </form>
  )
}
