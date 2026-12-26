import { useCallback, useEffect, useState } from "react"
import type { AttackType, CategoryId, Incident } from "@/types"
import { ATTACKS, CATEGORIES } from "./meta"
import { SEVERITIES, type Severity } from "./severity"

export type View = "month" | "list"
export interface AppState {
  view: View
  /** YYYY-MM */
  month: string
  /** YYYY-MM-DD */
  date: string
  id: string | null
  cats: CategoryId[]
  attacks: AttackType[]
  levels: Severity[]
  q: string
}

const SAVED = "cats"
/** 직접 고른 분야만 기억한다. 받은 링크의 분야는 남기지 않는다 */
export function saveCats(cats: CategoryId[]) {
  try { localStorage.setItem(SAVED, cats.join(",")) } catch { /* 저장 불가 환경 */ }
}
function savedCats() {
  try { return localStorage.getItem(SAVED)?.split(",") ?? [] } catch { return [] }
}

function read(incidents: Incident[], today: string): AppState {
  const p = new URLSearchParams(location.search)
  const id = p.get("id")
  const hit = incidents.find((i) => i.id === id)
  const d = p.get("d")
  const valid = d && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d)) && d <= today
  const date = hit?.date ?? (valid ? d : (incidents[0]?.date ?? today))
  const v = p.get("v")
  const list = (name: string) => p.get(name)?.split(",") ?? []
  // 특정 사고나 분야를 가리키는 주소가 아니면 지난번에 고른 분야로 연다
  const cats = p.has("c") || hit ? list("c") : savedCats()
  return {
    view: v === "list" ? v : "month",
    month: date.slice(0, 7),
    date,
    id: hit?.id ?? null,
    cats: CATEGORIES.map((c) => c.id).filter((c) => cats.includes(c)),
    attacks: ATTACKS.map((a) => a.id).filter((a) => list("a").includes(a)),
    levels: SEVERITIES.map((l) => l.id).filter((l) => list("s").includes(l)),
    q: p.get("q") ?? "",
  }
}

export function useAppState(incidents: Incident[], today: string) {
  const [state, setState] = useState(() => read(incidents, today))
  const patch = useCallback((p: Partial<AppState>) => setState((s) => ({ ...s, ...p })), [])

  useEffect(() => {
    const p = new URLSearchParams()
    if (state.id) p.set("id", state.id)
    else p.set("d", state.date)
    if (state.view !== "month") p.set("v", state.view)
    if (state.cats.length) p.set("c", state.cats.join(","))
    if (state.attacks.length) p.set("a", state.attacks.join(","))
    if (state.levels.length) p.set("s", state.levels.join(","))
    if (state.q) p.set("q", state.q)
    history.replaceState(null, "", `?${p}`)
  }, [state])

  return [state, patch] as const
}
