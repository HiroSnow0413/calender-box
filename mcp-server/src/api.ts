/** カレンダーボックスの REST API v1 を叩く薄いクライアント。 */

export interface ApiConfig {
  baseUrl: string
  token: string
}

export class ApiRequestError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message)
    this.name = 'ApiRequestError'
  }
}

export function loadConfig(): ApiConfig {
  const baseUrl = (process.env.CALENDER_BOX_URL ?? 'http://localhost:3000').replace(/\/$/, '')
  const token = process.env.CALENDER_BOX_TOKEN ?? ''

  if (!token) {
    throw new Error(
      'CALENDER_BOX_TOKEN が設定されていません。Web UI の「API トークン」画面で発行してください。',
    )
  }

  return { baseUrl, token }
}

export async function apiFetch<T>(
  config: ApiConfig,
  path: string,
  init: { method?: string; body?: unknown } = {},
): Promise<T> {
  const response = await fetch(`${config.baseUrl}/api/v1${path}`, {
    method: init.method ?? 'GET',
    headers: {
      authorization: `Bearer ${config.token}`,
      ...(init.body ? { 'content-type': 'application/json' } : {}),
    },
    body: init.body ? JSON.stringify(init.body) : undefined,
  })

  if (response.status === 204) return undefined as T

  const text = await response.text()
  const payload = text ? (JSON.parse(text) as Record<string, unknown>) : {}

  if (!response.ok) {
    const error = (payload.error ?? {}) as { code?: string; message?: string }
    throw new ApiRequestError(
      response.status,
      error.code ?? 'unknown',
      error.message ?? `API エラー (${response.status})`,
    )
  }

  return payload as T
}
