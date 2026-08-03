import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getViewer } from '@/lib/session'
import { previewInvite } from '@/lib/groups'
import { acceptInviteAction } from '@/app/groups/actions'

export const dynamic = 'force-dynamic'

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const viewer = await getViewer()
  const invite = await previewInvite(token)

  if (!invite) {
    return (
      <div className="mx-auto max-w-md rounded-lg border border-stone-200 bg-white p-6 text-center">
        <h1 className="text-lg font-bold">招待リンクが無効です</h1>
        <p className="mt-2 text-sm text-stone-600">
          有効期限が切れているか、既に無効化されています。招待した方に再発行を依頼してください。
        </p>
      </div>
    )
  }

  if (!viewer) {
    redirect(`/login?callbackUrl=/invite/${token}`)
  }

  return (
    <div className="mx-auto max-w-md space-y-4 rounded-lg border border-stone-200 bg-white p-6">
      <h1 className="text-lg font-bold">グループへの招待</h1>
      <div>
        <p className="text-xl font-semibold">{invite.group.name}</p>
        {invite.group.description && (
          <p className="mt-1 text-sm text-stone-600">{invite.group.description}</p>
        )}
      </div>
      <p className="rounded bg-blue-50 px-3 py-2 text-xs text-blue-900">
        参加すると、このグループに共有されたイベントがあなたのカレンダーに表示され、公開欄とグループ欄の両方を見られるようになります。
      </p>
      <div className="flex gap-2">
        <form action={acceptInviteAction}>
          <input type="hidden" name="token" value={token} />
          <button type="submit" className="btn-primary">
            参加する
          </button>
        </form>
        <Link href="/calendar" className="btn-secondary">
          今はしない
        </Link>
      </div>
    </div>
  )
}
