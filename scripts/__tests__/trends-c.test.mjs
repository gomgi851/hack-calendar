import { advisoryTopic } from "../trends/advisories.mjs"
import { expect, it, vi } from "vitest"
import { accept, article, merge, parse, translate } from "../trends/opinions.mjs"
import { reports, series } from "../trends/jobs.mjs"
import { validate } from "../trends/validate.mjs"

const now = Date.parse("2026-12-23T09:00:00Z")
const updatedAt = new Date(now).toISOString()
const make = (n, publisher = "A") => article("Security " + n, "https://example.org/" + n, publisher, "global", now - n * 1000)

it("의견·인력 기사만 통과시키고 홍보·속보·자격증명을 제외한다", () => {
  expect(accept("[전문가 기고] 보안의 미래")).toBe(true)
  expect(accept("[인터뷰] 신제품 출시")).toBe(false)
  expect(accept("대규모 개인정보 유출")).toBe(false)
  expect(accept("AI 시대 보안 인력 연봉", null, true)).toBe(true)
  expect(accept("고객 자격증명 변경", null, true)).toBe(false)
  expect(accept("Kicking off Cybersecurity Career Week", "research", true)).toBe(false)
  expect(accept("Why privacy matters", "research")).toBe(true)
})

it("RSS 본문과 잘못된 날짜·주소를 버린다", () => {
  const row = "<item><title>[칼럼] &lt;b&gt;보안&lt;/b&gt;</title><link>https://a.kr/a</link><description>제외</description><pubDate>2026-01-01 11:11:11</pubDate></item>"
  const result = parse("<rss>" + row + row.replace("01-01", "02-30") + row.replace("a.kr", "b.kr") + "</rss>", ["매체", "https://a.kr/rss"])
  expect(result).toHaveLength(1)
  expect(result[0].title).toBe("[칼럼] 보안")
  expect(JSON.stringify(result)).not.toContain("제외")
  expect(reports({ results: [{ title: "Cyber jobs", link: "//other", public_timestamp: updatedAt }] })).toEqual([])
})

it("180일·미래·중복·매체 점유율·전체 상한과 기존 번역을 지킨다", () => {
  const items = Array.from({ length: 400 }, (_, i) => make(i, String(i % 5)))
  expect(merge([], items, now)).toHaveLength(300)
  const first = { ...make(1), titleKo: "보안" }
  const mixed = merge([first], [make(1), make(-1), make(180 * 86400 + 1), { ...make(2), title: first.title }], now)
  expect(mixed).toEqual([first])
  expect(merge([], [...items.slice(0, 15).map((_, i) => make(i)), make(16, "B")], now)).toHaveLength(4)
})

it("키가 없으면 보류하고 20건씩 묶어 429·503을 재시도한다", async () => {
  const rows = Array.from({ length: 21 }, (_, i) => make(i))
  const wait = vi.fn(), quota = vi.fn(() => true)
  const request = vi.fn((url, options) => {
    const body = JSON.parse(options.body)
    const titles = JSON.parse(body.contents[0].parts[0].text)
    expect(body.generationConfig.responseSchema.maxItems).toBe(titles.length)
    const text = JSON.stringify(titles.map(() => "보안"))
    return Response.json({ candidates: [{ content: { parts: [{ text }] } }] })
  }).mockResolvedValueOnce(new Response(null, { status: 429 })).mockResolvedValueOnce(new Response(null, { status: 503 }))
  await translate(rows, "", request, wait, quota)
  expect(request).not.toHaveBeenCalled()
  await translate(rows, "test", request, wait, quota)
  expect(quota).toHaveBeenCalledTimes(4)
  expect(wait.mock.calls).toEqual([[4000], [8000], [4000]])
  expect(rows.every(x => x.titleKo === "보안")).toBe(true)
})

it("계약 위반과 정렬·기간 중복을 잡는다", () => {
  const check = items => validate("opinions", { updatedAt, items }, now)
  check([make(1), make(2)])
  for (const patch of [{ id: make(1).id }, { url: make(1).url }, { url: "javascript:a" },
    { topic: "bad" }, { title: "a".repeat(513) }, { publishedAt: "2026-02-30" }, { publishedAt: "2027-01-01" }]) {
    expect(() => check([make(1), { ...make(2), ...patch }])).toThrow()
  }
  expect(() => check([make(2), make(1)])).toThrow()
  const data = { updatedAt, items: [], series: structuredClone(series) }
  validate("jobs", data, now)
  data.series[0].points[1].period = "2026-01"
  expect(() => validate("jobs", data, now)).toThrow(/period/)
})

it("advisoryTopic 은 낱말 속 글자를 AI 로 보지 않는다", () => {
  expect(advisoryTopic("Six Apart Movable Type contains a command injection")).toBe("web")
  expect(advisoryTopic("Mail server failed login")).not.toBe("ai")
  expect(advisoryTopic("AI 에이전트 보안 권고")).toBe("ai")
  expect(advisoryTopic("Cisco Secure Firewall")).toBe("network")
})
