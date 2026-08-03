import type { NextAuthConfig } from 'next-auth'

/**
 * 保護対象のパス（未ログインならログイン画面へリダイレクト）。
 *
 * `/events/[id]` は**意図的に含めない**。一般公開されたイベントは未ログインでも
 * 閲覧できる必要があるため。閲覧可否はページ側で `resolveScope` により判定し、
 * 見せてはいけないイベントは 404 を返す（403 だと存在自体が漏れる）。
 */
const PROTECTED_PREFIXES = ['/calendar', '/groups', '/settings']

/** イベントの作成・編集画面だけは未ログインで開けないようにする。 */
const PROTECTED_EVENT_PATHS = [/^\/events\/new$/, /^\/events\/[^/]+\/edit$/]

/**
 * Edge ミドルウェアからも読める、Prisma に依存しない設定。
 * 実際の認証処理（DB 参照）は src/auth.ts 側に置く。
 */
export const authConfig = {
  pages: {
    signIn: '/login',
  },
  providers: [],
  callbacks: {
    authorized({ auth, request }) {
      const isLoggedIn = Boolean(auth?.user)
      const { pathname } = request.nextUrl
      const isProtected =
        PROTECTED_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`)) ||
        PROTECTED_EVENT_PATHS.some((re) => re.test(pathname))

      if (isProtected) return isLoggedIn
      return true
    },
  },
} satisfies NextAuthConfig
