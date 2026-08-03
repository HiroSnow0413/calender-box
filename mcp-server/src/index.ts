#!/usr/bin/env node
/**
 * カレンダーボックスの MCP サーバー。
 *
 * 設計上の要点:
 *   イベントの作成・編集はエージェントに任せてよいが、**一般公開の判断は任せない**。
 *   一般公開禁止フラグ（ロック）の解除は Web UI からしか行えず、この MCP サーバーにも
 *   解除用のツールは存在しない。publish_event はロックが外れているイベントにしか効かない。
 */
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { z } from 'zod'
import { apiFetch, loadConfig, ApiRequestError, type ApiConfig } from './api.js'

const config: ApiConfig = loadConfig()

const server = new McpServer({ name: 'calender-box', version: '0.1.0' })

type ToolResult = {
  content: { type: 'text'; text: string }[]
  isError?: boolean
}

function ok(data: unknown): ToolResult {
  return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] }
}

function fail(message: string): ToolResult {
  return { content: [{ type: 'text', text: message }], isError: true }
}

/** API 呼び出しの例外を、エージェントが読んで次の行動を決められる文言に変換する。 */
async function run(fn: () => Promise<unknown>): Promise<ToolResult> {
  try {
    return ok(await fn())
  } catch (error) {
    if (error instanceof ApiRequestError) {
      if (error.code === 'public_locked') {
        return fail(
          'このイベントには一般公開禁止フラグ（ロック）が掛かっているため公開できません。' +
            'ロックの解除は、持ち主が Web UI のイベント詳細画面で行う必要があります。' +
            'このツールからは解除できません。利用者に解除を依頼してください。',
        )
      }
      if (error.code === 'insufficient_scope') {
        return fail(
          `トークンの権限が足りません: ${error.message}。` +
            'Web UI の「API トークン」画面で必要なスコープを持つトークンを発行してください。',
        )
      }
      if (error.status === 404) {
        return fail('イベントが見つからないか、閲覧する権限がありません。')
      }
      return fail(`${error.code}: ${error.message}`)
    }
    return fail(error instanceof Error ? error.message : String(error))
  }
}

const eventFields = {
  publicTitle: z
    .string()
    .describe('【公開欄】イベント名。一般公開すると誰でも見られる。'),
  publicDescription: z
    .string()
    .nullish()
    .describe('【公開欄】説明。一般公開すると誰でも見られる。'),
  publicLocation: z
    .string()
    .nullish()
    .describe('【公開欄】会場・場所。一般公開すると誰でも見られる。'),
  groupNote: z
    .string()
    .nullish()
    .describe(
      '【グループ欄】共有先グループのメンバーだけが見られる連絡事項。一般公開しても外部には出ない。外に出したくない情報はここへ。',
    ),
  groupLocation: z
    .string()
    .nullish()
    .describe('【グループ欄】集合場所など。共有先グループのメンバーだけが見られる。'),
  privateMemo: z
    .string()
    .nullish()
    .describe('【非公開欄】本人だけが見られるメモ。グループのメンバーにも見えない。'),
  startAt: z.string().describe('開始日時 (ISO 8601, 例: 2026-09-01T19:00:00+09:00)'),
  endAt: z.string().describe('終了日時 (ISO 8601)'),
  allDay: z.boolean().optional().describe('終日イベントかどうか'),
  groupIds: z
    .array(z.string())
    .optional()
    .describe('共有先グループの ID 配列。list_groups で取得できる。空なら自分のみ。'),
}

function normalizeDates<T extends { startAt: string; endAt: string }>(input: T) {
  return { ...input, startAt: new Date(input.startAt).toISOString(), endAt: new Date(input.endAt).toISOString() }
}

// ---------------------------------------------------------------------------
// 閲覧
// ---------------------------------------------------------------------------

server.registerTool(
  'list_events',
  {
    title: '自分のカレンダーのイベント一覧',
    description:
      '自分が作成したイベント、所属グループに共有されたイベント、参照インポートしたイベントを期間で取得する。',
    inputSchema: {
      from: z.string().optional().describe('取得開始日時 (ISO 8601)。既定は現在時刻。'),
      to: z.string().optional().describe('取得終了日時 (ISO 8601)。既定は30日後。'),
    },
  },
  async ({ from, to }) =>
    run(() => {
      const params = new URLSearchParams()
      if (from) params.set('from', new Date(from).toISOString())
      if (to) params.set('to', new Date(to).toISOString())
      const query = params.toString()
      return apiFetch(config, `/events${query ? `?${query}` : ''}`)
    }),
)

server.registerTool(
  'get_event',
  {
    title: 'イベントの詳細を取得',
    description:
      'イベント1件を取得する。返るフィールドは閲覧権限に応じて変わる（他人のイベントではグループ欄・非公開欄は返らない）。',
    inputSchema: { id: z.string().describe('イベント ID') },
  },
  async ({ id }) => run(() => apiFetch(config, `/events/${encodeURIComponent(id)}`)),
)

server.registerTool(
  'search_public_events',
  {
    title: '一般公開イベントを検索',
    description: '誰でも見られる一般公開イベントを検索する。認証不要の情報のみが返る。',
    inputSchema: {
      query: z.string().optional().describe('イベント名・会場・説明に対するキーワード'),
      groupSlug: z.string().optional().describe('特定グループの公開カレンダーに絞る場合のスラッグ'),
      limit: z.number().int().min(1).max(200).optional(),
    },
  },
  async ({ query, groupSlug, limit }) =>
    run(() => {
      const params = new URLSearchParams()
      if (query) params.set('q', query)
      if (groupSlug) params.set('group', groupSlug)
      if (limit) params.set('limit', String(limit))
      const qs = params.toString()
      return apiFetch(config, `/public/events${qs ? `?${qs}` : ''}`)
    }),
)

server.registerTool(
  'list_groups',
  {
    title: '所属グループの一覧',
    description: 'イベントの共有先として指定できるグループの一覧。groupIds に渡す ID はここで得る。',
    inputSchema: {},
  },
  async () => run(() => apiFetch(config, '/groups')),
)

// ---------------------------------------------------------------------------
// 作成・編集
// ---------------------------------------------------------------------------

server.registerTool(
  'create_event',
  {
    title: 'イベントを作成',
    description:
      'イベントを作成する。情報は公開範囲ごとに3つの欄へ書き分けること（publicTitle 等=誰でも / groupNote 等=グループ内 / privateMemo=本人のみ）。' +
      '作成されるイベントは必ず「自分のみ・一般公開ロックON」の状態で、この時点では一般公開されない。',
    inputSchema: eventFields,
  },
  async (input) =>
    run(() => apiFetch(config, '/events', { method: 'POST', body: normalizeDates(input) })),
)

server.registerTool(
  'update_event',
  {
    title: 'イベントを更新',
    description:
      'イベントの内容と共有先グループを更新する。全フィールドを指定すること（未指定の欄は空になる）。一般公開の切り替えはこのツールでは行えない。',
    inputSchema: { id: z.string().describe('イベント ID'), ...eventFields },
  },
  async ({ id, ...input }) =>
    run(() =>
      apiFetch(config, `/events/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: normalizeDates(input),
      }),
    ),
)

server.registerTool(
  'delete_event',
  {
    title: 'イベントを削除',
    description: '自分のイベントを削除する。',
    inputSchema: { id: z.string().describe('イベント ID') },
  },
  async ({ id }) =>
    run(async () => {
      await apiFetch(config, `/events/${encodeURIComponent(id)}`, { method: 'DELETE' })
      return { deleted: true, id }
    }),
)

// ---------------------------------------------------------------------------
// 一般公開（ロックが外れているイベントのみ）
// ---------------------------------------------------------------------------

server.registerTool(
  'publish_event',
  {
    title: 'イベントの一般公開を切り替える',
    description:
      'イベントを一般公開する / 取り下げる。' +
      '⚠️ 一般公開できるのは、持ち主が Web UI で「一般公開禁止フラグ」を解除済みのイベントだけ。' +
      'ロックが掛かったままなら失敗する。ロックの解除はこの MCP サーバーからは行えない（誤公開防止のため意図的にそうしている）。',
    inputSchema: {
      id: z.string().describe('イベント ID'),
      isPublic: z.boolean().describe('true で一般公開、false で公開を取り下げ'),
    },
  },
  async ({ id, isPublic }) =>
    run(() =>
      apiFetch(config, `/events/${encodeURIComponent(id)}/publish`, {
        method: 'POST',
        body: { isPublic },
      }),
    ),
)

// ---------------------------------------------------------------------------
// インポート
// ---------------------------------------------------------------------------

server.registerTool(
  'copy_event',
  {
    title: '他の人のイベントをコピーして自分の予定にする',
    description:
      '公開欄と日時だけを引き継いだ自分のイベントを新規作成する。グループ欄・非公開欄は引き継がれない。' +
      '作られるイベントは「自分のみ・ロックON」から始まる。',
    inputSchema: { id: z.string().describe('コピー元のイベント ID') },
  },
  async ({ id }) =>
    run(() => apiFetch(config, `/events/${encodeURIComponent(id)}/copy`, { method: 'POST' })),
)

server.registerTool(
  'subscribe_event',
  {
    title: 'イベントを参照インポートする',
    description:
      '他の人のイベントを自分のカレンダーに表示する。元イベントに追従し、編集はできない。元が非公開に戻れば自動的に消える。',
    inputSchema: { id: z.string().describe('イベント ID') },
  },
  async ({ id }) =>
    run(() => apiFetch(config, `/events/${encodeURIComponent(id)}/subscribe`, { method: 'POST' })),
)

server.registerTool(
  'unsubscribe_event',
  {
    title: '参照インポートを解除する',
    description: '参照インポートしたイベントを自分のカレンダーから外す。',
    inputSchema: { id: z.string().describe('イベント ID') },
  },
  async ({ id }) =>
    run(async () => {
      await apiFetch(config, `/events/${encodeURIComponent(id)}/subscribe`, { method: 'DELETE' })
      return { unsubscribed: true, id }
    }),
)

// ---------------------------------------------------------------------------

async function main() {
  await server.connect(new StdioServerTransport())
  console.error(`[calender-box-mcp] connected to ${config.baseUrl}`)
}

main().catch((error) => {
  console.error('[calender-box-mcp] fatal:', error)
  process.exit(1)
})
