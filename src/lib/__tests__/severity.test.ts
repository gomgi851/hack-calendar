import { expect, it } from "vitest"
import type { Incident } from "../../types"
import { severity } from "../severity"

const of = (p: Partial<Incident>) => severity({ category: "commerce", attack: "leak", affected: null, status: "confirmed", ...p })
const people = (count: number) => ({ count, unit: "명" as const })

it("금융·정부는 더 낮은 기준을 쓰고 경미가 없다", () => {
  for (const category of ["finance", "government"] as const) {
    expect(of({ category, affected: people(100_000) })).toBe("major")
    expect(of({ category, affected: people(50) })).toBe("caution")
    expect(of({ category, attack: "ddos" })).toBe("caution")
  }
})
it("그 외 분야는 100만, 1만에서 나뉜다", () => {
  expect(of({ affected: people(1_000_000) })).toBe("major")
  expect(of({ affected: people(999_999) })).toBe("caution")
  expect(of({ affected: people(9_999) })).toBe("minor")
})
it("규모 미공개는 주의, 디도스는 경미", () => {
  expect(of({})).toBe("caution")
  expect(of({ attack: "ddos" })).toBe("minor")
})
it("금액 기준", () => {
  expect(of({ category: "finance", affected: { count: 44_500_000_000, unit: "원" } })).toBe("major")
  expect(of({ affected: { count: 5_000_000_000, unit: "원" } })).toBe("caution")
})
it("해커 주장만으로는 중대가 되지 않는다", () => {
  expect(of({ status: "claimed", affected: people(5_000_000) })).toBe("caution")
})
