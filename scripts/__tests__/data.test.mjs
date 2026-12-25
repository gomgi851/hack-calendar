import { afterEach, expect, it, vi } from "vitest"
import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { collect, searchNaver } from "../collect.mjs"
import { checkLinks, validate } from "../validate.mjs"
import { classify, isRelevant } from "../lib/rules.mjs"
import { merge, parseFeed, plain } from "../lib/news.mjs"

const now = Date.parse("2026-03-01T00:05:00+09:00")
const xml = '<rss version="2.0"><channel><item><title><![CDATA[[단독] <b>쿠팡</b> 해킹 &amp; 개인정보 유출]]></title><link>https://example.org/a?x=1&amp;y=2</link><pubDate>2026-02-28 23:55:00</pubDate><description>본문</description></item></channel></rss>'
const article = parseFeed(xml, "테스트").items[0]
const news = { updatedAt: new Date(now).toISOString(), items: [article] }
const incident = {
  id: "2026-03-01-test", date: "2026-03-01", occurredAt: null, org: "예시",
  title: "침해 사고", summary: "조사 중이다.", attack: "leak", affected: null,
  category: "other", status: "investigating",
  sources: [{ title: "공지", publisher: "예시", url: "https://example.org", publishedAt: "2026-03-01" }],
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

it.each([
  ["SKT 해킹 피해", "telecom"], ["국내 가상자산거래소 해킹", "finance"],
  ["서울대병원 환자정보 유출", "medical"], ["관세청 해킹", "government"],
  ["연세대 랜섬웨어 피해", "education"], ["쿠팡 개인정보 유출", "commerce"],
  ["네이버클라우드 침해사고", "other"], ["국내 기업 해킹", null],
])("%s 분류", (title, category) => {
  expect(isRelevant(title)).toBe(true)
  expect(classify(title)).toBe(category)
})

it.each(["쿠팡 해킹 관련주 급등", "국내 해커톤 해킹 대회", "국내 라이프해킹",
  "일본 호텔 해킹 한국 여행객도 우려", "미국 병원 랜섬웨어 피해", "국내 해킹 탐지 솔루션 출시",
  "국내 공단 실제 침해사고 아닌 대응 훈련", "국내 기업 성장세"])("%s 제외", title => {
  expect(isRelevant(title)).toBe(false)
})

it("RSS를 평문으로 읽고 본문과 잘못된 링크를 거른다", () => {
  expect(article).toMatchObject({ title: "[단독] 쿠팡 해킹 & 개인정보 유출",
    url: "https://example.org/a?x=1&y=2", publishedAt: "2026-02-28T23:55:00+09:00" })
  expect(JSON.stringify(article)).not.toContain("본문")
  expect(plain("&#65;&#x42;&amp;quot;&lt;b&gt;글&lt;/b&gt;")).toBe('AB" 글')
  expect(() => parseFeed(xml.replace("https:", "javascript:"), "test")).toThrow()
  expect(() => parseFeed("<html>error</html>", "test")).toThrow()
})

it("여러 매체의 같은 사건은 묶고 다른 기관은 남긴다", () => {
  const at = (id, title, hour) => ({ ...article, id, title, url: "https://example.org/" + id, publishedAt: `2026-02-28T${hour}:00:00+09:00` })
  const same = [at("a", "중원대학교, 학사 DB 침해로 주민번호 유출", "10"), at("b", "[속보] 중원대학교 학사 DB 해킹…개인정보 유출", "12")]
  expect(merge(same, now).map(v => v.id)).toEqual(["a"])
  const other = [at("c", "펫닥도 더존비즈온 해킹 영향…개인정보 유출 가능성", "10"), at("d", "창비도 더존비즈온 해킹 영향…개인정보 유출 가능성", "12")]
  expect(merge(other, now)).toHaveLength(2)
})

it("URL, 비슷한 제목, 기한, 미래를 확인하고 최신 기사만 남긴다", () => {
  const copy = { ...article, id: "other", url: "https://example.org/b", title: "쿠팡 해킹… 개인정보 유출" }
  const newer = { ...article, title: "다른 제목", publishedAt: "2026-03-01T00:00:00+09:00" }
  expect(merge([article, copy], now)).toHaveLength(1)
  expect(merge([article, newer], now)).toEqual([newer])
  expect(merge([article], now + 401 * 86400000)).toEqual([])
  expect(merge([article], now - 86400000)).toEqual([])
})

it("공개일은 한국 시간 기준이다", () => {
  expect(validate([incident], news, now)).toEqual([])
})
it.each([
  ["date", "2026-02-29"], ["date", "2026-03-02"], ["id", "bad"],
  ["title", "가".repeat(41)], ["status", "unknown"], ["attack", "unknown"],
  ["category", null], ["occurredAt", "2026-03-02"], ["sources", []],
  ["affected", { count: -1, unit: "명" }], ["sources", [{ ...incident.sources[0], url: "file:///x" }]],
])("사건 %s 오류", (key, value) => {
  expect(validate([{ ...incident, [key]: value }], news, now).join()).toContain("." + key)
})

it("뉴스 발행시각, 식별자 중복, 정렬과 분류 오류를 표시한다", () => {
  const items = [article, { ...article, publishedAt: news.updatedAt, category: "wrong" }]
  const errors = validate([incident, incident], { ...news, items }, now).join()
  for (const label of ["publishedAt", "중복", "최신순", "category"]) expect(errors).toContain(label)
})

it("중복 URL을 한 번만 확인하고 차단, 소실, 일시 오류를 구분한다", async () => {
  const request = vi.fn(async s => {
    if (s === "dns") throw Error("DNS", { cause: { code: "ENOTFOUND" } })
    return new Response(null, { status: Number(s) })
  })
  vi.stubGlobal("fetch", request)
  const report = await checkLinks(["403", "429", "404", "404", "dns", "503", "200"])
  expect(request).toHaveBeenCalledTimes(6)
  expect(report.blocked).toHaveLength(2)
  expect(report.dead).toHaveLength(2)
  expect(report.unknown).toHaveLength(1)
})

it("RSS 일부 장애, 변경 없는 실행, 전체 실패 시 파일 보존", async () => {
  vi.spyOn(Date, "now").mockReturnValue(now)
  const folder = await mkdtemp(join(tmpdir(), "hack-calendar-"))
  const file = pathToFileURL(join(folder, "news.json"))
  try {
    await writeFile(file, JSON.stringify({ ...news, items: [] }))
    vi.stubGlobal("fetch", async url => new Response(url.includes("boannews") ? xml : "invalid"))
    await collect(file, {})
    const contents = await readFile(file, "utf8")
    expect(JSON.parse(contents).items).toHaveLength(1)
    const before = await stat(file)
    await collect(file, {})
    expect((await stat(file)).ino).toBe(before.ino)
    vi.stubGlobal("fetch", async () => new Response(null, { status: 503 }))
    await expect(collect(file, {})).rejects.toThrow("모든 RSS")
    expect(await readFile(file, "utf8")).toBe(contents)
  } finally {
    await rm(folder, { recursive: true })
  }
})

it("NAVER API HUB 인증과 CI 검색결과 비저장", async () => {
  const log = vi.spyOn(console, "log").mockImplementation(() => {})
  const request = vi.fn(async () => Response.json({ items: [{ title: "private", link: "https://example.org" }] }))
  vi.stubGlobal("fetch", request)
  await searchNaver({})
  expect(request).not.toHaveBeenCalled()
  await searchNaver({ NAVER_CLIENT_ID: "id", NAVER_CLIENT_SECRET: "secret", CI: "true" })
  const [url, options] = request.mock.calls[0]
  expect(url.host).toBe("naverapihub.apigw.ntruss.com")
  expect(options.headers["X-NCP-APIGW-API-KEY"]).toBe("secret")
  expect(JSON.stringify(log.mock.calls)).not.toContain("private")
})
