import { CircleAlert, OctagonAlert, TriangleAlert, type LucideIcon } from "lucide-react"
import type { AssessmentFile, Case, CategoryId, Incident } from "@/types"

export type Severity = "major" | "caution" | "minor"

export const SEVERITIES: { id: Severity; label: string; icon: LucideIcon }[] = [
  { id: "major", label: "중대", icon: OctagonAlert },
  { id: "caution", label: "주의", icon: TriangleAlert },
  { id: "minor", label: "경미", icon: CircleAlert },
]
/** 붉을수록 심각하다 */
export const TAG: Record<Severity, string> = {
  major: "bg-red text-white",
  caution: "bg-heat-2 text-ink dark:text-white",
  minor: "bg-shade text-soft",
}
export const severityOf = (id: Severity) => SEVERITIES.find((s) => s.id === id)!

/** 돈과 신원 정보를 쥔 곳: 더 낮은 기준을 쓰고 '경미'를 주지 않는다 */
const SENSITIVE: CategoryId[] = ["finance", "government"]

/**
 * 규칙
 *            중대                       주의                     경미
 * 금융·정부  10만 명(건) / 10억 원 이상  나머지 전부              없음
 * 그 외      100만 명(건) / 100억 원 이상  1만 명(건) / 10억 원 이상,  그 미만,
 *                                       규모 미공개              규모 미공개 디도스
 * 해커 주장만 있는 사고는 '중대'로 올리지 않는다.
 */
export function severity(i: Pick<Incident, "category" | "attack" | "affected" | "status">): Severity {
  const strict = SENSITIVE.includes(i.category)
  const won = i.affected?.unit === "원"
  const n = i.affected?.count
  const majorAt = won ? (strict ? 1e9 : 1e10) : strict ? 1e5 : 1e6
  const cautionAt = won ? 1e9 : 1e4

  if (n !== undefined && n >= majorAt) return i.status === "claimed" ? "caution" : "major"
  if (strict) return "caution"
  if (n === undefined) return i.attack === "ddos" ? "minor" : "caution"
  return n >= cautionAt ? "caution" : "minor"
}

const RANK: Record<Severity, number> = { major: 0, caution: 1, minor: 2 }
export const bySeverity = (a: Case, b: Case) =>
  RANK[a.severity] - RANK[b.severity] || (b.affected?.count ?? 0) - (a.affected?.count ?? 0)

/** 분류 결과를 사건에 합친다. 결과가 없는 사건은 위 규칙으로 매긴다 */
export function toCases(incidents: Incident[], file: AssessmentFile | null): Case[] {
  const cases = incidents.map((i): Case => {
    const a = file?.items[i.id]
    const playbooks = (a?.playbooks ?? []).flatMap((id) => {
      const p = file?.playbooks?.[id]
      return p ? [{ id, ...p }] : []
    })
    const advisories = (a?.advisories ?? []).flatMap((id) => {
      const adv = file?.advisories?.[id]
      return adv ? [{ id, ...adv }] : []
    })
    const similarWhy = Object.fromEntries((a?.similarMeta ?? []).map((m) => [m.id, m.why]))
    return {
      ...i,
      severity: a?.severity ?? severity(i),
      reasons: (a?.reasons ?? []).flatMap((r) => file?.criteria[r] ?? []),
      vector: a?.vector ?? null,
      facts: a?.facts ?? [],
      playbooks,
      advisories,
      similar: [],
      similarWhy,
    }
  })
  const byId = new Map(cases.map((c) => [c.id, c]))
  for (const c of cases) c.similar = (file?.items[c.id]?.similar ?? []).flatMap((id) => byId.get(id) ?? [])
  return cases.sort((a, b) => b.date.localeCompare(a.date) || bySeverity(a, b))
}
