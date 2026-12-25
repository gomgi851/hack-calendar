import type { CSSProperties } from "react"
import { CircleAlert, OctagonAlert, TriangleAlert, type LucideIcon } from "lucide-react"
import type { CategoryId, Incident } from "@/types"

export type Severity = "major" | "caution" | "minor"

export const SEVERITIES: { id: Severity; label: string; icon: LucideIcon }[] = [
  { id: "major", label: "중대", icon: OctagonAlert },
  { id: "caution", label: "주의", icon: TriangleAlert },
  { id: "minor", label: "경미", icon: CircleAlert },
]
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
export const bySeverity = (a: Incident, b: Incident) =>
  RANK[severity(a)] - RANK[severity(b)] || (b.affected?.count ?? 0) - (a.affected?.count ?? 0)

/** 심각할수록 진하게: 중대는 꽉 찬 면, 주의는 옅은 면, 경미는 테두리만 */
export function weight(level: Severity, solid: string, tone: string): CSSProperties {
  if (level === "major") return { background: solid, borderColor: solid, color: "#fff" }
  if (level === "caution")
    return { background: `color-mix(in srgb, ${tone} 20%, var(--paper))`, borderColor: "transparent", color: "var(--ink)" }
  return { background: "var(--paper)", borderColor: `color-mix(in srgb, ${tone} 55%, var(--paper))`, color: "var(--ink)" }
}
export const stampStyle = (i: Incident): CSSProperties => {
  const s = weight(severity(i), `var(--${i.category})`, `var(--${i.category}-i)`)
  return i.status === "claimed" ? { ...s, borderColor: `var(--${i.category}-i)`, borderStyle: "dashed" } : s
}
export const stampIcon = (i: Incident): CSSProperties | undefined =>
  severity(i) === "major" ? undefined : { color: `var(--${i.category}-i)` }
