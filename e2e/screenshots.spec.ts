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

test('主要画面のスクリーンショット', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await login(page, 'alice@example.com')

  for (const view of ['month', 'week', 'day', 'agenda']) {
    await page.goto(`/calendar?view=${view}`)
    await page.waitForTimeout(300)
    await page.screenshot({ path: `${OUT}/calendar-${view}.png`, fullPage: true })
  }

  await page.goto('/events/new')
  await page.screenshot({ path: `${OUT}/event-form.png`, fullPage: true })

  // 一般公開済みイベントの詳細（所有者視点）
  await page.goto('/calendar?view=agenda')
  await page.click('a:has-text("スターライト 夏の野外ライブ")')
  await page.waitForURL(/\/events\//)
  await page.screenshot({ path: `${OUT}/event-detail-owner.png`, fullPage: true })

  // 公開プレビューのダイアログ（ロック解除済みなので再ロックの確認から）
  await page.goto('/calendar?view=agenda')
  await page.click('a:has-text("ファンクラブ定例ミーティング")')
  await page.waitForURL(/\/events\//)
  await page.getByRole('button', { name: '🔓 一般公開のロックを解除する' }).click()
  await page.waitForTimeout(300)
  await page.screenshot({ path: `${OUT}/publish-dialog.png` })

  await page.goto('/groups')
  await page.screenshot({ path: `${OUT}/groups.png`, fullPage: true })

  // 未ログインで見た公開ページ
  await page.context().clearCookies()
  await page.goto('/g/starlight-fc')
  await page.screenshot({ path: `${OUT}/public-group-calendar.png`, fullPage: true })
  await page.goto('/discover')
  await page.screenshot({ path: `${OUT}/discover.png`, fullPage: true })
})
