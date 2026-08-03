import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getViewer } from '@/lib/session'

export default async function LandingPage() {
  const viewer = await getViewer()
  if (viewer) redirect('/calendar')

  return (
    <div className="mx-auto max-w-3xl space-y-10 py-8">
      <section className="space-y-4">
        <h1 className="text-3xl font-bold leading-tight">
          1つのイベントを、
          <br />
          自分だけ・グループ・一般公開に同時に出し分ける。
        </h1>
        <p className="text-stone-600">
          公開用カレンダーへの再入力は不要です。イベントは1つのまま、見る人によって表示される内容が変わります。
        </p>
        <div className="flex gap-3">
          <Link href="/signup" className="btn-primary">
            はじめる
          </Link>
          <Link href="/discover" className="btn-secondary">
            公開イベントをさがす
          </Link>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold">入力欄がスコープごとに分かれています</h2>
        <p className="text-sm text-stone-600">
          「うっかり公開」を防ぐため、書く場所そのものを分けています。グループ欄に書いた内容は、一般公開してもサーバーから外に出ません。
        </p>
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="scope-section scope-section--public">
            <p className="font-semibold text-orange-800">🌐 公開欄</p>
            <p className="mt-1 text-sm text-orange-900">
              一般公開すると誰でも見られます。イベント名や会場など。
            </p>
          </div>
          <div className="scope-section scope-section--group">
            <p className="font-semibold text-blue-800">👥 グループ欄</p>
            <p className="mt-1 text-sm text-blue-900">
              共有したグループのメンバーだけ。集合場所や連絡事項など。
            </p>
          </div>
          <div className="scope-section scope-section--private">
            <p className="font-semibold text-stone-700">🔒 非公開欄</p>
            <p className="mt-1 text-sm text-stone-700">
              あなただけ。持ち物メモや個人的な覚え書きなど。
            </p>
          </div>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold">一般公開は二段階</h2>
        <p className="text-sm text-stone-600">
          イベントを作ると<strong>一般公開禁止フラグ</strong>
          がONになっています。ロックを解除し、公開される内容をプレビューで確認してからでないと、一般公開できません。
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold">API と MCP に対応</h2>
        <p className="text-sm text-stone-600">
          個人アクセストークンを発行すれば、外部ツールや AI
          エージェントからイベントを操作できます。ただし
          <strong>公開ロックの解除だけは API から実行できません</strong>
          。一般公開の判断は必ず人の手を通ります。
        </p>
      </section>
    </div>
  )
}
