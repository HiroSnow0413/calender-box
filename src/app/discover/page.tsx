import { getViewer } from '@/lib/session'
import { listPublicEvents } from '@/lib/events'
import { PublicEventList } from '@/components/PublicEventList'
import type { PublicEventDTO } from '@/lib/visibility'

export const dynamic = 'force-dynamic'

export default async function DiscoverPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>
}) {
  const { q } = await searchParams
  const viewer = await getViewer()
  const events = (await listPublicEvents({ query: q?.trim() || undefined })) as PublicEventDTO[]

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div>
        <h1 className="text-xl font-bold">公開イベントをさがす</h1>
        <p className="mt-1 text-sm text-stone-600">
          一般公開されたイベントの一覧です。表示されているのは公開欄の内容だけで、グループ限定の情報は含まれません。
        </p>
      </div>

      <form className="flex gap-2">
        <input
          name="q"
          defaultValue={q ?? ''}
          placeholder="イベント名・会場・説明で検索"
          className="field-input"
        />
        <button type="submit" className="btn-primary shrink-0">
          検索
        </button>
      </form>

      <PublicEventList
        events={events}
        canImport={Boolean(viewer)}
        emptyMessage={
          q ? `「${q}」に一致する公開イベントはありません。` : '公開中のイベントはまだありません。'
        }
      />

      {!viewer && (
        <p className="text-center text-sm text-stone-600">
          ログインすると、気になるイベントを自分のカレンダーに取り込めます。
        </p>
      )}
    </div>
  )
}
