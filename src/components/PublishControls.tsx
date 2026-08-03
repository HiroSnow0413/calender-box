'use client'

import { useState } from 'react'
import { setPublicAction, setPublicLockAction } from '@/app/events/actions'

export interface PublicPreview {
  publicTitle: string
  publicDescription: string | null
  publicLocation: string | null
  period: string
  ownerName: string | null
}

/**
 * 一般公開の二段階フロー。
 *
 *   1. 一般公開禁止フラグ（ロック）を解除する  ← 確認ダイアログで公開範囲を明示
 *   2. 一般公開を ON にする                    ← 公開プレビューを見せて最終確認
 *
 * どちらも意図的な操作を要求することで、うっかり公開を防ぐ。
 */
export function PublishControls({
  eventId,
  publicLockEnabled,
  isPublic,
  sharedGroupNames,
  preview,
  republishWarning,
}: {
  eventId: string
  publicLockEnabled: boolean
  isPublic: boolean
  sharedGroupNames: string[]
  preview: PublicPreview
  /** コピー元がグループ限定だった場合の注意喚起。 */
  republishWarning: { sourceOwnerName: string | null } | null
}) {
  const [dialog, setDialog] = useState<'unlock' | 'publish' | null>(null)

  return (
    <section className="rounded-lg border border-stone-200 bg-white p-4">
      <h2 className="mb-3 font-semibold">公開範囲</h2>

      {/* --- グループ公開 --- */}
      <div className="mb-4 flex items-start gap-2 rounded border border-blue-200 bg-blue-50 p-3 text-sm">
        <span aria-hidden>👥</span>
        <div>
          <p className="font-medium text-blue-900">グループ公開</p>
          {sharedGroupNames.length > 0 ? (
            <p className="text-blue-800">
              {sharedGroupNames.join('、')} のメンバーが、公開欄とグループ欄を見られます。
            </p>
          ) : (
            <p className="text-blue-800">
              どのグループにも共有していません。編集画面から共有先を選べます。
            </p>
          )}
        </div>
      </div>

      {/* --- 一般公開 --- */}
      <div
        className={`rounded border p-3 text-sm ${
          isPublic ? 'border-orange-300 bg-orange-50' : 'border-stone-300 bg-stone-50'
        }`}
      >
        <div className="flex items-start gap-2">
          <span aria-hidden>{isPublic ? '🌐' : '🔐'}</span>
          <div className="flex-1">
            {isPublic ? (
              <>
                <p className="font-medium text-orange-900">一般公開中</p>
                <p className="text-orange-800">
                  ログインしていない人を含め、誰でも公開欄を見られます。グループ欄と非公開欄は出ていません。
                </p>
              </>
            ) : publicLockEnabled ? (
              <>
                <p className="font-medium text-stone-800">一般公開禁止フラグ: ON</p>
                <p className="text-stone-600">
                  このフラグがONの間は一般公開できません。誤って公開しないための安全装置です。
                </p>
              </>
            ) : (
              <>
                <p className="font-medium text-stone-800">一般公開禁止フラグ: OFF（未公開）</p>
                <p className="text-stone-600">
                  一般公開できる状態です。まだ公開はされていません。
                </p>
              </>
            )}
          </div>
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          {publicLockEnabled && (
            <button type="button" className="btn-secondary" onClick={() => setDialog('unlock')}>
              🔓 一般公開のロックを解除する
            </button>
          )}

          {!publicLockEnabled && !isPublic && (
            <>
              <button type="button" className="btn-publish" onClick={() => setDialog('publish')}>
                🌐 一般公開する
              </button>
              <form action={setPublicLockAction}>
                <input type="hidden" name="eventId" value={eventId} />
                <input type="hidden" name="locked" value="true" />
                <button type="submit" className="btn-secondary">
                  🔒 ロックを掛け直す
                </button>
              </form>
            </>
          )}

          {isPublic && (
            <>
              <form action={setPublicAction}>
                <input type="hidden" name="eventId" value={eventId} />
                <input type="hidden" name="isPublic" value="false" />
                <button type="submit" className="btn-secondary">
                  一般公開を取り下げる
                </button>
              </form>
              <form action={setPublicLockAction}>
                <input type="hidden" name="eventId" value={eventId} />
                <input type="hidden" name="locked" value="true" />
                <button type="submit" className="btn-danger">
                  🔒 取り下げてロックを掛け直す
                </button>
              </form>
            </>
          )}
        </div>
      </div>

      {/* ------------------------- 確認ダイアログ ------------------------- */}
      {dialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-lg bg-white p-5 shadow-xl">
            {dialog === 'unlock' ? (
              <>
                <h3 className="text-lg font-bold">一般公開のロックを解除しますか？</h3>
                <p className="mt-2 text-sm text-stone-600">
                  解除しても、まだ公開はされません。解除後に「一般公開する」を押してはじめて公開されます。
                </p>
              </>
            ) : (
              <>
                <h3 className="text-lg font-bold">このイベントを一般公開しますか？</h3>
                <p className="mt-2 text-sm text-stone-600">
                  公開すると、ログインしていない人を含め誰でも次の内容を見られるようになります。
                </p>
              </>
            )}

            {/* 公開プレビュー: サーバーが実際に返す PUBLIC スコープの内容 */}
            <div className="mt-4">
              <p className="mb-1 text-xs font-medium text-stone-500">
                公開される内容（これがすべてです）
              </p>
              <div className="rounded border-2 border-orange-300 bg-orange-50 p-3 text-sm">
                <p className="font-semibold text-orange-900">{preview.publicTitle}</p>
                <p className="text-orange-800">{preview.period}</p>
                {preview.publicLocation && (
                  <p className="text-orange-800">📍 {preview.publicLocation}</p>
                )}
                {preview.publicDescription && (
                  <p className="mt-1 whitespace-pre-wrap text-orange-900">
                    {preview.publicDescription}
                  </p>
                )}
                {preview.ownerName && (
                  <p className="mt-2 text-xs text-orange-700">作成者: {preview.ownerName}</p>
                )}
              </div>
              <p className="mt-2 text-xs text-stone-600">
                👥 グループ欄と 🔒 非公開欄は含まれていません。一般公開しても外部には出ません。
              </p>
            </div>

            {dialog === 'publish' && republishWarning && (
              <div className="mt-4 rounded border-2 border-amber-400 bg-amber-50 p-3 text-sm text-amber-900">
                <p className="font-semibold">⚠️ このイベントは他の人の予定からコピーしたものです</p>
                <p className="mt-1">
                  コピー元（{republishWarning.sourceOwnerName ?? '他のユーザー'}
                  さんの予定）は一般公開されていませんでした。公開してよいか、作成者に確認することをおすすめします。
                </p>
              </div>
            )}

            {dialog === 'publish' && (
              <p className="mt-4 rounded bg-stone-100 px-3 py-2 text-xs text-stone-600">
                一度公開すると、他のユーザーが内容をコピーできるようになります。あとで公開を取り下げても、コピーされた予定は残ります。
              </p>
            )}

            <div className="mt-5 flex justify-end gap-2">
              <button type="button" className="btn-secondary" onClick={() => setDialog(null)}>
                やめる
              </button>
              {dialog === 'unlock' ? (
                <form action={setPublicLockAction} onSubmit={() => setDialog(null)}>
                  <input type="hidden" name="eventId" value={eventId} />
                  <input type="hidden" name="locked" value="false" />
                  <button type="submit" className="btn-primary">
                    ロックを解除する
                  </button>
                </form>
              ) : (
                <form action={setPublicAction} onSubmit={() => setDialog(null)}>
                  <input type="hidden" name="eventId" value={eventId} />
                  <input type="hidden" name="isPublic" value="true" />
                  <button type="submit" className="btn-publish">
                    公開する
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
