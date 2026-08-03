import { redirect } from 'next/navigation'
import { getViewer } from '@/lib/session'
import { listApiTokens } from '@/lib/api-tokens'
import { fmtDateTime } from '@/lib/calendar'
import { TokenCreator } from '@/components/TokenCreator'
import { revokeTokenAction } from './actions'

export const dynamic = 'force-dynamic'

export default async function TokensPage() {
  const viewer = await getViewer()
  if (!viewer) redirect('/login')

  const tokens = await listApiTokens({ id: viewer.id, groupIds: viewer.groupIds })

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div>
        <h1 className="text-xl font-bold">API トークン</h1>
        <p className="mt-1 text-sm text-stone-600">
          外部ツールや AI エージェント（MCP）からカレンダーを操作するためのトークンです。
        </p>
      </div>

      <TokenCreator />

      <section className="rounded-lg border border-stone-200 bg-white p-4">
        <h2 className="mb-3 font-semibold">発行済みのトークン</h2>
        {tokens.length === 0 ? (
          <p className="text-sm text-stone-600">まだトークンはありません。</p>
        ) : (
          <ul className="divide-y divide-stone-100">
            {tokens.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center gap-2 py-2 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{t.name}</p>
                  <p className="font-mono text-xs text-stone-500">{t.prefix}…</p>
                  <p className="text-xs text-stone-500">
                    {t.scopes.join(' / ')} ・ 作成 {fmtDateTime(t.createdAt)}
                    {t.lastUsedAt && ` ・ 最終利用 ${fmtDateTime(t.lastUsedAt)}`}
                  </p>
                </div>
                <form action={revokeTokenAction}>
                  <input type="hidden" name="tokenId" value={t.id} />
                  <button type="submit" className="text-xs text-red-600 hover:underline">
                    失効させる
                  </button>
                </form>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-lg border border-stone-200 bg-white p-4 text-sm">
        <h2 className="mb-2 font-semibold">使い方</h2>
        <pre className="overflow-x-auto rounded bg-stone-100 p-3 text-xs">
{`curl -H "Authorization: Bearer <token>" \\
  ${process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000'}/api/v1/events`}
        </pre>
        <p className="mt-3 text-stone-600">
          MCP サーバーの設定方法は、リポジトリの{' '}
          <code className="rounded bg-stone-100 px-1 text-xs">mcp-server/README.md</code>{' '}
          を参照してください。
        </p>
      </section>
    </div>
  )
}
