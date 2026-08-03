import { VISIBILITY_LABEL_TEXT, type VisibilityLabel } from '@/lib/visibility'

const STYLES: Record<VisibilityLabel, string> = {
  PRIVATE: 'bg-stone-200 text-stone-700',
  GROUP: 'bg-blue-100 text-blue-800',
  PUBLIC: 'bg-orange-100 text-orange-800',
  GROUP_AND_PUBLIC: 'bg-orange-100 text-orange-800',
}

const ICONS: Record<VisibilityLabel, string> = {
  PRIVATE: '🔒',
  GROUP: '👥',
  PUBLIC: '🌐',
  GROUP_AND_PUBLIC: '👥🌐',
}

export function VisibilityBadge({
  label,
  size = 'md',
}: {
  label: VisibilityLabel
  size?: 'sm' | 'md'
}) {
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 rounded font-medium ${STYLES[label]} ${
        size === 'sm' ? 'px-1 py-0 text-[10px]' : 'px-2 py-0.5 text-xs'
      }`}
    >
      <span aria-hidden>{ICONS[label]}</span>
      {VISIBILITY_LABEL_TEXT[label]}
    </span>
  )
}

/** カレンダーのイベントチップに付ける、公開範囲を表す縦線の色。 */
export const LABEL_ACCENT: Record<VisibilityLabel, string> = {
  PRIVATE: 'border-l-stone-400',
  GROUP: 'border-l-blue-500',
  PUBLIC: 'border-l-orange-500',
  GROUP_AND_PUBLIC: 'border-l-orange-500',
}
