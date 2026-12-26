import type { Case, CategoryId } from "@/types"
import { shiftDay } from "./calendar"
import { SEVERITIES } from "./severity"

const rank = (i: Case) => SEVERITIES.findIndex((s) => s.id === i.severity)
/** 피해액은 심각도 기준과 같은 비율(10만 명 = 10억 원)로 사람 수와 견준다 */
const size = (i: Case) => (i.affected ? i.affected.count / (i.affected.unit === "원" ? 10000 : 1) : 0)

/** end 까지 7일의 요약 */
export function weekSummary(cases: Case[], end: string) {
  const days = Array.from({ length: 7 }, (_, n) => shiftDay(end, n - 6))
  const within = (from: string, to: string) => cases.filter((i) => i.date >= from && i.date <= to)
  const items = within(days[0], end)
  const cats = new Map<CategoryId, number>()
  for (const i of items) cats.set(i.category, (cats.get(i.category) ?? 0) + 1)
  return {
    items,
    before: within(shiftDay(end, -13), shiftDay(end, -7)).length,
    days: days.map((date) => ({ date, items: items.filter((i) => i.date === date) })),
    top: [...items].sort((a, b) => rank(a) - rank(b) || size(b) - size(a) || b.date.localeCompare(a.date)).slice(0, 5),
    cats: [...cats].sort((a, b) => b[1] - a[1]),
  }
}
