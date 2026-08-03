import { test, type Page } from '@playwright/test'

/**
 * 画面確認用のスクリーンショットを撮る。テストではなく目視確認のための補助。
 *   CHROMIUM_PATH=... npx playwright test screenshots
 */
const OUT = process.env.SHOT_DIR ?? 'screenshots'

async function login(page: Page, email: string) {
  await page.goto('/login')
  await page.fill('#email', email)
  await page.fill('#password', 'password123')
  await page.click('button[type="submit"]')
  await page.waitForURL('**/calendar')
}

async function openEvent(page: Page, title: string) {
  await page.goto('/calendar?view=agenda')
  await page.click(`a:has-text("${title}")`)
  await page.waitForURL(/\/events\//)
}

test('カレンダー4ビュー', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await login(page, 'alice@example.com')

  for (const view of ['month', 'week', 'day', 'agenda']) {
    await page.goto(`/calendar?view=${view}`)
    await page.waitForTimeout(300)
    await page.screenshot({ path: `${OUT}/calendar-${view}.png`, fullPage: true })
  }
})

test('イベント作成フォーム', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await login(page, 'alice@example.com')
  await page.goto('/events/new')
  await page.screenshot({ path: `${OUT}/event-form.png`, fullPage: true })
})

/**
 * 同一イベントを3者の視点で撮る。加算的な公開範囲の効果が一番わかる。
 * 「スターライト 夏の野外ライブ」はグループ公開＋一般公開の状態。
 */
test('同じイベントの3者視点', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })

  // ① 所有者（アリス）— 全部見える
  await login(page, 'alice@example.com')
  await openEvent(page, 'スターライト 夏の野外ライブ')
  const url = page.url()
  await page.screenshot({ path: `${OUT}/view-1-owner.png`, fullPage: true })

  // ② グループメンバー（ボブ）— 公開欄＋グループ欄。非公開欄は見えない
  await page.context().clearCookies()
  await login(page, 'bob@example.com')
  await page.goto(url)
  await page.screenshot({ path: `${OUT}/view-2-group-member.png`, fullPage: true })

  // ③ 未ログインの第三者 — 公開欄のみ
  await page.context().clearCookies()
  await page.goto(url)
  await page.screenshot({ path: `${OUT}/view-3-public.png`, fullPage: true })
})

test('公開プレビューのダイアログ', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await login(page, 'alice@example.com')
  await openEvent(page, 'ファンクラブ定例ミーティング')
  await page.getByRole('button', { name: '🔓 一般公開のロックを解除する' }).click()
  await page.waitForTimeout(300)
  await page.screenshot({ path: `${OUT}/publish-dialog.png` })
})

test('グループとAPIトークン', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await login(page, 'alice@example.com')

  await page.goto('/groups')
  await page.screenshot({ path: `${OUT}/groups.png`, fullPage: true })

  await page.click('a:has-text("スターライト ファンクラブ")')
  await page.waitForURL(/\/groups\//)
  await page.screenshot({ path: `${OUT}/group-detail.png`, fullPage: true })

  await page.goto('/settings/tokens')
  await page.screenshot({ path: `${OUT}/api-tokens.png`, fullPage: true })
})

test('未ログインで見える画面', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })

  await page.goto('/')
  await page.screenshot({ path: `${OUT}/landing.png`, fullPage: true })

  await page.goto('/discover')
  await page.screenshot({ path: `${OUT}/discover.png`, fullPage: true })

  await page.goto('/g/starlight-fc')
  await page.screenshot({ path: `${OUT}/public-group-calendar.png`, fullPage: true })
})
