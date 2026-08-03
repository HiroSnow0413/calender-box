'use client'

import { useEffect, useState } from 'react'

/** 招待URLの表示とコピー。origin はブラウザ側でしか確定しないので client component にする。 */
export function InviteLink({ token }: { token: string }) {
  const [url, setUrl] = useState(`/invite/${token}`)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    setUrl(`${window.location.origin}/invite/${token}`)
  }, [token])

  async function copy() {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false)
    }
  }

  return (
    <div className="flex items-center gap-2">
      <input readOnly value={url} className="field-input flex-1 text-xs" onFocus={(e) => e.target.select()} />
      <button type="button" onClick={copy} className="btn-secondary shrink-0 text-xs">
        {copied ? 'コピーしました' : 'コピー'}
      </button>
    </div>
  )
}
