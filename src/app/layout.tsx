import type { Metadata } from 'next'
import Link from 'next/link'
import './globals.css'
import { getViewer } from '@/lib/session'
import { signOut } from '@/auth'

export const metadata: Metadata = {
  title: 'カレンダーボックス — みんなのイベント共有カレンダー',
  description:
    '1つのイベントを、自分だけ・グループ・一般公開に同時に出し分けられる共有カレンダー。二重入力も登録漏れもありません。',
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const viewer = await getViewer()

  return (
    <html lang="ja">
      <body>
        <header className="border-b border-stone-200 bg-white">
          <div className="mx-auto flex max-w-6xl items-center gap-4 px-4 py-3">
            <Link href={viewer ? '/calendar' : '/'} className="text-lg font-bold">
              📅 カレンダーボックス
            </Link>
            <nav className="flex flex-1 items-center gap-4 text-sm">
              {viewer && (
                <>
                  <Link href="/calendar" className="hover:underline">
                    マイカレンダー
                  </Link>
                  <Link href="/groups" className="hover:underline">
                    グループ
                  </Link>
                </>
              )}
              <Link href="/discover" className="hover:underline">
                さがす
              </Link>
              {viewer && (
                <Link href="/settings/tokens" className="hover:underline">
                  API
                </Link>
              )}
            </nav>
            {viewer ? (
              <div className="flex items-center gap-3 text-sm">
                <span className="text-stone-500">{viewer.displayName}</span>
                <form
                  action={async () => {
                    'use server'
                    await signOut({ redirectTo: '/' })
                  }}
                >
                  <button type="submit" className="text-stone-500 hover:underline">
                    ログアウト
                  </button>
                </form>
              </div>
            ) : (
              <div className="flex items-center gap-2 text-sm">
                <Link href="/login" className="hover:underline">
                  ログイン
                </Link>
                <Link href="/signup" className="btn-primary">
                  新規登録
                </Link>
              </div>
            )}
          </div>
        </header>
        <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
      </body>
    </html>
  )
}
