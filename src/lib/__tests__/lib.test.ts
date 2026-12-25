import { describe, expect, it } from "vitest"
import type { Incident } from "../../types"
import { affectedLabel, getCalendarCells, monthRange, newsDate, shiftDay } from "../calendar"
import { toICS } from "../ics"

const incident: Incident = {
  id: "2025-12-31-sample", org: "가나다은행", category: "finance", attack: "leak", date: "2025-12-31", occurredAt: null,
  title: "고객 정보, 유출", summary: "아주 긴 설명입니다. ".repeat(12).trim(), affected: null, status: "confirmed",
  sources: [{ title: "t", publisher: "p", url: "https://example.com/a", publishedAt: "2025-12-31" }],
}

describe("달력", () => {
  it("일요일부터 시작해 주 단위로 채운다", () => {
    const cells = getCalendarCells("2026-12")
    expect(cells.length % 7).toBe(0)
    expect(cells[0].date).toBe("2026-11-29")
    expect(cells.filter((c) => c.inMonth)).toHaveLength(31)
  })
  it("윤년 2월과 연말을 넘긴다", () => {
    expect(getCalendarCells("2028-02").filter((c) => c.inMonth)).toHaveLength(29)
    expect(shiftDay("2025-12-31", 1)).toBe("2026-01-01")
    expect(monthRange("2025-11", "2026-02")).toEqual(["2025-11", "2025-12", "2026-01", "2026-02"])
  })
  it("큰 수는 만 단위로 줄인다", () => {
    expect(affectedLabel({ count: 23244649, unit: "명" })).toBe("2324만 명")
    expect(affectedLabel({ count: 9999, unit: "건" })).toBe("9,999 건")
  })
  it("UTC 기사 시각을 한국 날짜로 옮긴다", () => {
    expect(newsDate({ id: "", title: "", publisher: "", url: "", category: null, publishedAt: "2026-12-24T20:00:00Z" })).toBe("2026-12-25")
  })
})

describe("구독 파일", () => {
  const ics = toICS([incident], "https://example.com/")
  it("한 줄이 75바이트를 넘지 않는다", () => {
    for (const line of ics.split("\r\n")) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75)
  })
  it("종료일은 다음 날이고 쉼표를 이스케이프한다", () => {
    expect(ics).toContain("DTEND;VALUE=DATE:20260101")
    expect(ics.replaceAll("\r\n ", "")).toContain("SUMMARY:가나다은행 고객 정보\\, 유출")
  })
})
