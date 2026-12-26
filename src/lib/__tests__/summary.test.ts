import { expect, it } from "vitest"
import type { Case } from "@/types"
import { weekSummary } from "../summary"

const c = (id: string, date: string, severity: Case["severity"], count = 0, unit: "명" | "원" = "명") =>
  ({ id, date, severity, category: "finance", affected: count ? { count, unit } : null }) as Case

it("7일만 세고, 직전 7일과 견주고, 심각도와 규모 순으로 고른다", () => {
  const s = weekSummary([
    c("a", "2027-01-02", "minor", 900), c("b", "2027-01-01", "major", 5000), c("won", "2026-12-31", "major", 10_000_000, "원"),
    c("big", "2026-12-27", "major", 90_000), c("old", "2026-12-26", "major", 1e7), c("older", "2026-12-20", "minor"), c("out", "2026-12-19", "minor"),
  ], "2027-01-02")
  expect(s.items).toHaveLength(4)
  expect(s.before).toBe(2)
  expect(s.days.map((d) => d.items.length)).toEqual([1, 0, 0, 0, 1, 1, 1])
  expect(s.top.map((i) => i.id)).toEqual(["big", "b", "won", "a"])
  expect(s.cats).toEqual([["finance", 4]])
})
