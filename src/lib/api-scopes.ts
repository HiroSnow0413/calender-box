/**
 * API トークンのスコープ定義。
 * クライアントコンポーネントからも読むので、Node の crypto に依存させないこと。
 */

export const API_SCOPES = ['events:read', 'events:write', 'events:publish', 'groups:read'] as const

export type ApiScope = (typeof API_SCOPES)[number]

export const SCOPE_DESCRIPTIONS: Record<ApiScope, string> = {
  'events:read': 'イベントの閲覧',
  'events:write': 'イベントの作成・編集・削除',
  'events:publish': '一般公開の ON / OFF（ロック解除済みのイベントに限る）',
  'groups:read': '所属グループの閲覧',
}

export function isApiScope(value: string): value is ApiScope {
  return (API_SCOPES as readonly string[]).includes(value)
}
