// getCalendarCells 는 big-calendar (MIT, Leonardo Ramos)에서 가져와 고쳤다. licenses/big-calendar.txt
import { addDays, format, getDaysInMonth, parseISO } from "date-fns"
import type { Case, Incident, NewsItem } from "@/types"

export const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"]
export const key = (d: Date) => format(d, "yyyy-MM-dd")
export const todayKST = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date())

export function getCalendarCells(month: string) {
  const first = parseISO(`${month}-01`)
  const lead = first.getDay()
  const total = Math.ceil((lead + getDaysInMonth(first)) / 7) * 7
  return Array.from({ length: total }, (_, i) => {
    const date = key(addDays(first, i - lead))
    return { date, day: Number(date.slice(8)), inMonth: date.startsWith(month), weekday: i % 7 }
  })
}

export function shiftMonth(month: string, n: number) {
  const [y, m] = month.split("-").map(Number)
  return format(new Date(y, m - 1 + n, 1), "yyyy-MM")
}
export function monthRange(from: string, to: string) {
  const out: string[] = []
  for (let m = from; m <= to; m = shiftMonth(m, 1)) out.push(m)
  return out
}
export const shiftDay = (date: string, n: number) => key(addDays(parseISO(date), n))

export function groupBy<T>(items: T[], by: (t: T) => string) {
  const map = new Map<string, T[]>()
  for (const it of items) {
    const k = by(it)
    const list = map.get(k)
    if (list) list.push(it)
    else map.set(k, [it])
  }
  return map
}

/** 뉴스는 +09:00 으로 저장되지만 다른 표기도 한국 날짜로 맞춘다 */
export const newsDate = (n: NewsItem) =>
  n.publishedAt.endsWith("+09:00")
    ? n.publishedAt.slice(0, 10)
    : new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date(n.publishedAt))

/**
 * 기사 제목에 나온 기관으로 등록된 사고를 찾는다. 여러 기관이 겹치면 긴 이름(웅진씽크빅 > 웅진),
 * 같은 기관이면 기사와 가장 가까운 사고를 고른다. 후속 보도는 60일까지 본다.
 */
export function findIncident(n: NewsItem, cases: Case[]) {
  const day = newsDate(n)
  const from = shiftDay(day, -60)
  const until = shiftDay(day, 2)
  return cases
    .filter((i) => i.date >= from && i.date <= until && (/^[a-z]+$/i.test(i.org) ? new RegExp(`(?<![a-z])${i.org}(?![a-z])`, "i").test(n.title) : n.title.includes(i.org)))
    .sort((a, b) => b.org.length - a.org.length || b.date.localeCompare(a.date))[0] as Case | undefined
}

export const shortDay = (date: string) => `${Number(date.slice(5, 7))}월 ${Number(date.slice(8))}일`

export const dayLabel = (date: string) => {
  const d = parseISO(date)
  return `${d.getMonth() + 1}월 ${d.getDate()}일 ${WEEKDAYS[d.getDay()]}요일`
}

export function affectedLabel(a: NonNullable<Incident["affected"]>) {
  const n =
    a.count >= 10000
      ? new Intl.NumberFormat("ko-KR", { notation: "compact", maximumFractionDigits: a.count >= 1e8 || a.count < 1e5 ? 1 : 0, roundingMode: "trunc" }).format(a.count)
      : a.count.toLocaleString("ko-KR")
  return `${n} ${a.unit}`
}

export function matches(i: Incident, q: string) {
  const text = `${i.org} ${i.title} ${i.summary}`.toLowerCase()
  return q.toLowerCase().split(/\s+/).every((w) => text.includes(w))
}

/** 건수가 많을수록 진한 칸. 0~4 단계, 경계값은 각 단계의 시작 건수 */
const HEAT = ["bg-paper", "bg-heat-1", "bg-heat-2", "bg-heat-3", "bg-heat-4 text-white"]
export const heat = (n: number, steps: number[]) => HEAT[steps.filter((s) => n >= s).length]
export const DAY_STEPS = [1, 3, 5, 7]
export const MONTH_STEPS = [1, 5, 20, 50]
