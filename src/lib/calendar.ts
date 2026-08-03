import {
  addDays,
  addMonths,
  addWeeks,
  eachDayOfInterval,
  endOfDay,
  endOfMonth,
  endOfWeek,
  isSameDay,
  isSameMonth,
  startOfDay,
  startOfMonth,
  startOfWeek,
} from 'date-fns'
import { formatInTimeZone, fromZonedTime, toZonedTime } from 'date-fns-tz'
import { ja } from 'date-fns/locale'
import { visibilityLabel, type VisibilityLabel } from '@/lib/visibility'
import type { CalendarEntry } from '@/lib/events'

/** 表示タイムゾーンは Asia/Tokyo 固定（複数TZ切替は将来対応）。 */
export const APP_TZ = 'Asia/Tokyo'

/** 曜日などを日本語で出すため、常に ja ロケールを渡す。 */
function fmt(instant: Date, pattern: string): string {
  return formatInTimeZone(instant, APP_TZ, pattern, { locale: ja })
}

export type CalendarView = 'month' | 'week' | 'day' | 'agenda'

export const VIEW_LABELS: Record<CalendarView, string> = {
  month: '月',
  week: '週',
  day: '日',
  agenda: '一覧',
}

export function parseView(raw: string | undefined | null): CalendarView {
  return raw === 'week' || raw === 'day' || raw === 'agenda' ? raw : 'month'
}

/** URL の ?date=yyyy-MM-dd を、その日の Asia/Tokyo 0時を指す UTC 時刻に変換する。 */
export function parseAnchor(raw: string | undefined | null): Date {
  if (raw && /^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const parsed = fromZonedTime(`${raw}T00:00:00`, APP_TZ)
    if (!Number.isNaN(parsed.getTime())) return parsed
  }
  return fromZonedTime(`${todayKey()}T00:00:00`, APP_TZ)
}

export function toAnchorParam(instant: Date): string {
  return fmt(instant, 'yyyy-MM-dd')
}

export function todayKey(): string {
  return formatInTimeZone(new Date(), APP_TZ, 'yyyy-MM-dd')
}

/**
 * Asia/Tokyo の壁時計として日付計算をするためのヘルパー。
 * `zoned` はローカルフィールドが東京の壁時計を表す Date。
 */
function zoned(instant: Date): Date {
  return toZonedTime(instant, APP_TZ)
}
function unzoned(wall: Date): Date {
  return fromZonedTime(wall, APP_TZ)
}

/** ビューが取得すべき期間（UTC 時刻）。 */
export function viewRange(view: CalendarView, anchor: Date): { from: Date; to: Date } {
  const w = zoned(anchor)

  switch (view) {
    case 'month':
      return {
        from: unzoned(startOfWeek(startOfMonth(w), { weekStartsOn: 0 })),
        to: unzoned(endOfWeek(endOfMonth(w), { weekStartsOn: 0 })),
      }
    case 'week':
      return {
        from: unzoned(startOfWeek(w, { weekStartsOn: 0 })),
        to: unzoned(endOfWeek(w, { weekStartsOn: 0 })),
      }
    case 'day':
      return { from: unzoned(startOfDay(w)), to: unzoned(endOfDay(w)) }
    case 'agenda':
      return { from: unzoned(startOfDay(w)), to: unzoned(endOfDay(addDays(w, 60))) }
  }
}

export function shiftAnchor(view: CalendarView, anchor: Date, direction: -1 | 1): Date {
  const w = zoned(anchor)
  switch (view) {
    case 'month':
      return unzoned(addMonths(w, direction))
    case 'week':
      return unzoned(addWeeks(w, direction))
    case 'day':
      return unzoned(addDays(w, direction))
    case 'agenda':
      return unzoned(addDays(w, direction * 30))
  }
}

export function periodTitle(view: CalendarView, anchor: Date): string {
  switch (view) {
    case 'month':
      return fmt(anchor, 'yyyy年 M月')
    case 'week': {
      const from = unzoned(startOfWeek(zoned(anchor), { weekStartsOn: 0 }))
      const to = unzoned(endOfWeek(zoned(anchor), { weekStartsOn: 0 }))
      return `${fmt(from, 'yyyy年 M月d日')} 〜 ${fmt(to, 'M月d日')}`
    }
    case 'day':
      return fmt(anchor, 'yyyy年 M月d日 (E)')
    case 'agenda':
      return `${fmt(anchor, 'yyyy年 M月d日')} からの予定`
  }
}

// ---------------------------------------------------------------------------
// カレンダーに描画するアイテム
// ---------------------------------------------------------------------------

export interface CalendarItem {
  id: string
  title: string
  /** UTC 時刻 */
  startAt: Date
  endAt: Date
  allDay: boolean
  label: VisibilityLabel
  isOwn: boolean
  isSubscribed: boolean
  ownerName: string | null
  location: string | null
}

export function toCalendarItem(entry: CalendarEntry): CalendarItem {
  const e = entry.event
  return {
    id: e.id,
    title: e.publicTitle,
    startAt: new Date(e.startAt),
    endAt: new Date(e.endAt),
    allDay: e.allDay,
    label: visibilityLabel({
      isPublic: e.isPublic,
      groupShares:
        e.scope === 'PUBLIC' ? [] : e.sharedGroups.map((g) => ({ groupId: g.id })),
    }),
    isOwn: entry.isOwn,
    isSubscribed: entry.isSubscribed,
    ownerName: e.ownerName,
    location: (e.scope === 'PUBLIC' ? e.publicLocation : e.groupLocation || e.publicLocation) ?? null,
  }
}

/** 日付セル。 */
export interface DayCell {
  /** その日の Asia/Tokyo 0時を指す UTC 時刻 */
  date: Date
  key: string
  dayOfMonth: number
  weekday: number
  isToday: boolean
  isCurrentMonth: boolean
  items: CalendarItem[]
}

function buildCells(from: Date, to: Date, monthAnchor: Date | null, items: CalendarItem[]): DayCell[] {
  const days = eachDayOfInterval({ start: zoned(from), end: zoned(to) })
  const today = zoned(new Date())
  const anchorZoned = monthAnchor ? zoned(monthAnchor) : null

  return days.map((wall) => {
    const dayStart = unzoned(startOfDay(wall))
    const dayEnd = unzoned(endOfDay(wall))
    return {
      date: dayStart,
      key: fmt(dayStart, 'yyyy-MM-dd'),
      dayOfMonth: Number(fmt(dayStart, 'd')),
      weekday: Number(fmt(dayStart, 'i')) % 7,
      isToday: isSameDay(wall, today),
      isCurrentMonth: anchorZoned ? isSameMonth(wall, anchorZoned) : true,
      items: items
        .filter((it) => it.startAt < dayEnd && it.endAt > dayStart)
        .sort((a, b) => {
          if (a.allDay !== b.allDay) return a.allDay ? -1 : 1
          return a.startAt.getTime() - b.startAt.getTime()
        }),
    }
  })
}

/** 月ビュー: 週ごとの2次元配列。 */
export function buildMonthWeeks(anchor: Date, items: CalendarItem[]): DayCell[][] {
  const { from, to } = viewRange('month', anchor)
  const cells = buildCells(from, to, anchor, items)
  const weeks: DayCell[][] = []
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7))
  return weeks
}

/** 週ビュー / 日ビュー用の日セル。 */
export function buildDayCells(view: 'week' | 'day', anchor: Date, items: CalendarItem[]): DayCell[] {
  const { from, to } = viewRange(view, anchor)
  return buildCells(from, to, null, items)
}

/** 一覧ビュー: 予定のある日だけを日付順に。 */
export function buildAgendaDays(anchor: Date, items: CalendarItem[]): DayCell[] {
  const { from, to } = viewRange('agenda', anchor)
  return buildCells(from, to, null, items).filter((c) => c.items.length > 0)
}

// ---------------------------------------------------------------------------
// 表示フォーマット
// ---------------------------------------------------------------------------

export function fmtTime(instant: Date): string {
  return fmt(instant, 'HH:mm')
}

export function fmtDate(instant: Date): string {
  return fmt(instant, 'yyyy年M月d日 (E)')
}

export function fmtDateTime(instant: Date): string {
  return fmt(instant, 'yyyy年M月d日 (E) HH:mm')
}

/** <input type="datetime-local"> 用の値。 */
export function toLocalInputValue(instant: Date): string {
  return fmt(instant, "yyyy-MM-dd'T'HH:mm")
}

/** <input type="datetime-local"> の値を UTC 時刻に戻す。 */
export function fromLocalInputValue(value: string): Date {
  return fromZonedTime(value, APP_TZ)
}

export function fmtEventPeriod(start: Date, end: Date, allDay: boolean): string {
  if (allDay) {
    return isSameDay(zoned(start), zoned(end))
      ? `${fmtDate(start)}（終日）`
      : `${fmtDate(start)} 〜 ${fmtDate(end)}（終日）`
  }
  return isSameDay(zoned(start), zoned(end))
    ? `${fmtDate(start)} ${fmtTime(start)} 〜 ${fmtTime(end)}`
    : `${fmtDateTime(start)} 〜 ${fmtDateTime(end)}`
}

export const WEEKDAY_LABELS = ['日', '月', '火', '水', '木', '金', '土']
