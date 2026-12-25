import { describe, expect, it } from "vitest"
import type { Incident } from "../../types"
import { affectedLabel, findIncident, getCalendarCells, monthRange, newsDate, shiftDay } from "../calendar"
import type { Case } from "@/types"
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

describe("findIncident", () => {
  const c = (org: string, date: string) => ({ id: `${date}-${org}`, org, date }) as Case
  const n = (title: string) => ({ id: "", title, publisher: "", url: "", category: null, publishedAt: "2026-12-25T09:00:00+09:00" })
  const cases = [c("연세대", "2026-12-24"), c("웅진씽크빅", "2026-12-04"), c("웅진", "2026-12-24"), c("연세대", "2026-10-22"), c("CU", "2026-12-11"), c("KT", "2025-09-11")]
  it("같은 기관이면 가장 가까운 사고를 고른다", () => expect(findIncident(n("연세대, 또 해킹"), cases)?.date).toBe("2026-12-24"))
  it("표기가 달라도 같은 기관으로 본다", () => {
    const list = [{ ...cases[0], org: "포스텍", date: "2026-11-19" }, { ...cases[0], org: "아트박스 품", date: "2026-12-15" }]
    const at = (title: string, day: string) => findIncident({ ...n(title), publishedAt: `${day}T09:00:00+09:00` }, list)?.org
    expect(at("포항공대 해킹 피해 확대", "2026-11-20")).toBe("포스텍")
    expect(at("아트박스 온라인몰 ‘품(POOM)’ 해킹", "2026-12-15")).toBe("아트박스 품")
  })
  it("긴 기관명을 먼저 고른다", () => expect(findIncident(n("웅진씽크빅 유출"), cases)?.org).toBe("웅진씽크빅"))
  it("영문 이름은 낱말로만 찾고 오래된 사고는 잇지 않는다", () => {
    expect(findIncident(n("SECURITY 점검"), cases)).toBeUndefined()
    expect(findIncident(n("KT 해킹"), cases)).toBeUndefined()
  })
})
