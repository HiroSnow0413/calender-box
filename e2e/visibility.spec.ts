import { test, expect, type Page } from '@playwright/test'

/**
 * 主要フローの E2E。
 * `npx tsx prisma/seed.ts` でシードを投入した状態を前提にする。
 */

const PASSWORD = 'password123'

/** 実行時刻に依存しないよう、テスト用イベントは十分先の日時に置く。 */
const FUTURE_START = '2027-03-15T19:00'
const FUTURE_END = '2027-03-15T21:00'
/** そのイベントが含まれる期間を表示するためのアンカー。 */
const FUTURE_DATE = '2027-03-15'

async function login(page: Page, email: string) {
  await page.goto('/login')
  await page.fill('#email', email)
  await page.fill('#password', PASSWORD)
  await page.click('button[type="submit"]')
  await page.waitForURL('**/calendar', { timeout: 15000 })
}

async function logout(page: Page) {
  await page.click('button:has-text("ログアウト")')
  await page.waitForURL('/')
}

async function openEvent(page: Page, title: string, date = FUTURE_DATE) {
  await page.goto(`/calendar?view=agenda&date=${date}`)
  await page.click(`a:has-text("${title}")`)
  await page.waitForURL(/\/events\//)
}

test('4つのビュー（月・週・日・一覧）が表示できる', async ({ page }) => {
  await login(page, 'alice@example.com')

  for (const [label, marker] of [
    ['月', '日'],
    ['週', '00:00'],
    ['日', '00:00'],
    ['一覧', ''],
  ] as const) {
    await page.click(`a:has-text("${label}")`)
    await expect(page.locator('h1')).toContainText('マイカレンダー')
    if (marker) await expect(page.getByText(marker).first()).toBeVisible()
  }
})

test('作成直後のイベントは一般公開できず、ロック解除→プレビュー確認→公開の二段階を踏む', async ({
  page,
}) => {
  await login(page, 'alice@example.com')

  // --- 作成 ---
  // 既定値は「当日10時」なので、実行時刻によっては /discover の
  // 「これから開催されるイベント」条件から外れてしまう。明示的に先の日付を入れる。
  await page.goto('/events/new')
  await page.fill('#startAt', FUTURE_START)
  await page.fill('#endAt', FUTURE_END)
  await page.fill('#publicTitle', 'E2E 検証イベント')
  await page.fill('#publicLocation', '公開してよい会場')
  await page.fill('#groupNote', 'グループ限定の秘密メモ')
  await page.fill('#privateMemo', '自分だけの秘密メモ')
  await page.check('input[name="groupIds"]')
  await page.click('button:has-text("作成する")')
  await page.waitForURL(/\/events\//)

  // --- 作成直後はロックON。「一般公開する」ボタンは出ていない ---
  await expect(page.getByText('一般公開禁止フラグ: ON')).toBeVisible()
  await expect(page.getByRole('button', { name: /一般公開する/ })).toHaveCount(0)

  // --- ロック解除（確認ダイアログに公開プレビューが出る） ---
  await page.getByRole('button', { name: '🔓 一般公開のロックを解除する' }).click()

  const dialog = page.locator('div.fixed.inset-0')
  await expect(dialog.getByText('公開される内容（これがすべてです）')).toBeVisible()

  // プレビューにグループ欄・非公開欄が含まれていないこと
  await expect(dialog).toContainText('E2E 検証イベント')
  await expect(dialog).not.toContainText('グループ限定の秘密メモ')
  await expect(dialog).not.toContainText('自分だけの秘密メモ')

  await dialog.getByRole('button', { name: 'ロックを解除する', exact: true }).click()
  await expect(page.getByText('一般公開禁止フラグ: OFF（未公開）')).toBeVisible()

  // --- 公開（もう一度プレビュー確認） ---
  await page.getByRole('button', { name: '🌐 一般公開する' }).click()
  await expect(dialog.getByText('公開すると、ログインしていない人を含め')).toBeVisible()
  await dialog.getByRole('button', { name: '公開する', exact: true }).click()
  await expect(page.getByText('一般公開中')).toBeVisible()

  // --- 監査ログに記録されている ---
  await expect(page.getByText('🔓 一般公開のロックを解除')).toBeVisible()
  await expect(page.getByText('🌐 一般公開を開始')).toBeVisible()
})

test('一般公開してもグループ欄・非公開欄は外部に出ない（同一レコードでの出し分け）', async ({
  page,
}) => {
  // --- 未ログインの第三者として見る ---
  await page.goto('/discover?q=E2E 検証イベント')
  await page.click('a:has-text("E2E 検証イベント")')

  await expect(page.getByRole('heading', { name: 'E2E 検証イベント' })).toBeVisible()
  await expect(page.getByText('公開してよい会場')).toBeVisible()
  await expect(page.getByText('グループ限定の秘密メモ')).toHaveCount(0)
  await expect(page.getByText('自分だけの秘密メモ')).toHaveCount(0)
  await expect(page.getByText('👥 グループ欄')).toHaveCount(0)

  // HTML そのものに含まれていないこと（クライアント側で隠しているだけではない）
  const html = await page.content()
  expect(html).not.toContain('グループ限定の秘密メモ')
  expect(html).not.toContain('自分だけの秘密メモ')
})

test('グループメンバーはグループ欄まで見えるが、非公開欄は見えない', async ({ page }) => {
  await login(page, 'bob@example.com')
  await openEvent(page, 'E2E 検証イベント')

  await expect(page.getByText('グループ限定の秘密メモ')).toBeVisible()
  await expect(page.getByText('自分だけの秘密メモ')).toHaveCount(0)
  expect(await page.content()).not.toContain('自分だけの秘密メモ')

  // 他人のイベントなので編集・公開操作は出ない
  await expect(page.getByRole('link', { name: '編集' })).toHaveCount(0)
  await expect(page.getByText('公開範囲')).toHaveCount(0)
})

test('コピーは公開欄だけを引き継ぎ、自分のみ・ロックONで作られる', async ({ page }) => {
  await login(page, 'bob@example.com')
  await openEvent(page, 'E2E 検証イベント')

  await page.click('button:has-text("コピーして作成")')
  await page.waitForURL(/copied=1/)

  await expect(page.getByText('コピーしました')).toBeVisible()
  await expect(page.getByText('公開してよい会場')).toBeVisible()
  await expect(page.getByText('グループ限定の秘密メモ')).toHaveCount(0)
  await expect(page.getByText('一般公開禁止フラグ: ON')).toBeVisible()
  await expect(page.getByText('さんの予定からコピーして作成されました')).toBeVisible()
})

test('参照インポートは元イベントに追従し、公開が取り下げられると消える', async ({ page }) => {
  await login(page, 'carol@example.com')

  await page.goto('/discover?q=E2E 検証イベント')
  await page.click('button:has-text("🔗 参照")')

  await page.goto(`/calendar?view=agenda&date=${FUTURE_DATE}`)
  await expect(page.getByText('E2E 検証イベント')).toBeVisible()
  await logout(page)

  // 作成者が公開を取り下げる
  await login(page, 'alice@example.com')
  await openEvent(page, 'E2E 検証イベント')
  await page.click('button:has-text("一般公開を取り下げる")')
  await expect(page.getByText('一般公開禁止フラグ: OFF（未公開）')).toBeVisible()
  await logout(page)

  // 購読者のカレンダーから消えている
  await login(page, 'carol@example.com')
  await page.goto(`/calendar?view=agenda&date=${FUTURE_DATE}`)
  await expect(page.getByText('E2E 検証イベント')).toHaveCount(0)
})

test('グループの一般公開カレンダーは、公開されたイベントだけを載せる', async ({ page }) => {
  await page.goto('/g/starlight-fc')

  await expect(page.getByRole('heading', { name: 'スターライト ファンクラブ' })).toBeVisible()
  // 一般公開済みのライブは載る
  await expect(page.getByText('スターライト 夏の野外ライブ 2026')).toBeVisible()
  // グループ限定の定例ミーティングは載らない
  await expect(page.getByText('ファンクラブ定例ミーティング')).toHaveCount(0)
  // グループ欄の内容も出ない
  expect(await page.content()).not.toContain('22番ゲート')
})

test('公開カレンダーが無効なグループのページは 404', async ({ page }) => {
  const response = await page.goto('/g/dev-team')
  expect(response?.status()).toBe(404)
})
