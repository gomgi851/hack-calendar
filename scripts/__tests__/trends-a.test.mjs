import { describe, expect, it } from "vitest"
import { computeStarsWeek, isExcludedRepo, pruneHistory, selectProjects, sortProjects } from "../trends/projects.mjs"
import { extractArxivIdFromUrl, isHighlyCited, normalizePaperId, normalizeSignals, parseArxivXml, reconstructAbstract, sortPapers } from "../trends/papers.mjs"
import { applySummaries, cleanText, guessTopic, httpUrl, summarizeWithGemini } from "../trends/summarize.mjs"

describe("trends/summarize", () => {
  it("strips tags, entities, control chars and caps length", () => {
    expect(cleanText("<b>Hello</b> &amp; world\n\t!", 20)).toBe("Hello & world !")
    expect(cleanText("a".repeat(30), 10)).toBe("aaaaaaaaa…")
  })

  it("allows only http(s) URLs without credentials", () => {
    expect(httpUrl("https://github.com/org/repo#readme")).toBe("https://github.com/org/repo")
    expect(httpUrl("javascript:alert(1)")).toBeNull()
    expect(httpUrl("https://user:pass@example.com")).toBeNull()
  })

  it("guesses topic heuristically", () => {
    expect(guessTopic("LLM prompt injection firewall")).toBe("ai")
    expect(guessTopic("Windows malware reverse engineering debugger")).toBe("malware")
    expect(guessTopic("Kubernetes SBOM container vulnerability scanner")).toBe("cloud")
  })

  it("keeps existing finalized summaries and marks only missing items pending without key", async () => {
    const items = [
      { id: "a", title: "A", raw: "Raw description A", summary: "", topic: "other" },
      { id: "b", title: "B", raw: "Raw description B", summary: "", topic: "other" },
    ]
    const oldMap = new Map([["a", { id: "a", summary: "기존 한국어 설명", topic: "vuln" }]])
    const pending = await applySummaries(items, oldMap, {}, "project", {})
    expect(items[0].summary).toBe("기존 한국어 설명")
    expect(items[0].topic).toBe("vuln")
    expect(items[1].summary).toBe("Raw description B")
    expect(pending).toHaveProperty("b")
    expect(pending).not.toHaveProperty("a")
  })

  it("calls Gemini with JSON schema when key is set and ignores invalid topic/id", async () => {
    let calledUrl = ""
    const mockFetch = async url => {
      calledUrl = String(url)
      return new Response(JSON.stringify({
        candidates: [{
          content: {
            parts: [{
              text: JSON.stringify([
                { id: "a", summary: "보안 스캐너 도구", topic: "vuln" },
                { id: "unknown", summary: "무시됨", topic: "ai" },
              ]),
            }],
          },
        }],
      }), { status: 200 })
    }
    const result = await summarizeWithGemini(
      [{ id: "a", title: "A", raw: "Security scanner" }],
      "project",
      { GEMINI_API_KEY: "test-key" },
      { fetch: mockFetch, intervalMs: 0 },
    )
    expect(calledUrl).toContain("gemini-3.5-flash-lite")
    expect(result.get("a")).toEqual({ summary: "보안 스캐너 도구", topic: "vuln" })
    expect(result.has("unknown")).toBe(false)
  })
})

describe("trends/projects", () => {
  const baseRepo = {
    full_name: "org/sec-scanner",
    description: "Open-source vulnerability scanner for cloud apps",
    topics: ["security"],
    stargazers_count: 120,
    forks_count: 20,
    language: "Go",
    license: { spdx_id: "MIT" },
    created_at: "2026-11-10T00:00:00Z",
    pushed_at: "2026-12-20T00:00:00Z",
  }

  it("excludes awesome lists, PoCs, checklists, non-security repos, and star anomalies", () => {
    expect(isExcludedRepo(baseRepo)).toBe(false)
    expect(isExcludedRepo({ ...baseRepo, full_name: "org/awesome-security" })).toBe(true)
    expect(isExcludedRepo({ ...baseRepo, full_name: "org/API-Security-Checklist" })).toBe(true)
    expect(isExcludedRepo({ ...baseRepo, full_name: "org/cve-2026-poc" })).toBe(true)
    expect(isExcludedRepo({ ...baseRepo, description: "React framework with security built in", topics: ["react"] })).toBe(true)
    expect(isExcludedRepo({ ...baseRepo, stargazers_count: 1000, forks_count: 0 })).toBe(true)
    expect(isExcludedRepo({ ...baseRepo, fork: true })).toBe(true)
  })

  it("computes starsWeek from 7-10 day old snapshot and prunes >35 day history", () => {
    const history = {
      "2026-11-01": { "org/a": 10 },
      "2026-12-18": { "org/a": 100 },
      "2026-12-24": { "org/a": 130 },
    }
    const pruned = pruneHistory(history, "2026-12-25")
    expect(Object.keys(pruned)).toEqual(["2026-12-18", "2026-12-24"])
    expect(computeStarsWeek("org/a", 150, pruned, "2026-12-25")).toBe(50)
    expect(computeStarsWeek("org/new", 150, pruned, "2026-12-25")).toBeNull()
  })

  it("ensures new projects outnumber active projects and sorts by starsWeek desc", () => {
    const now = Date.parse("2026-12-25T00:00:00Z")
    const mk = (i, created) => ({
      ...baseRepo,
      full_name: `org/repo-${i}-${created.slice(0, 4)}`,
      stargazers_count: 50 + i,
      created_at: `${created}T00:00:00Z`,
    })
    const newList = Array.from({ length: 6 }, (_, i) => mk(i, "2026-11-01"))
    const activeList = Array.from({ length: 6 }, (_, i) => mk(i + 10, "2024-01-01"))
    const picked = selectProjects(newList, activeList, now, 10)
    const newCount = picked.filter(r => r.created_at.startsWith("2026")).length
    expect(newCount).toBeGreaterThan(picked.length / 2)

    const sorted = sortProjects([
      { id: "a", stars: 100, starsWeek: null },
      { id: "b", stars: 50, starsWeek: 30 },
      { id: "c", stars: 200, starsWeek: 10 },
    ])
    expect(sorted.map(x => x.id)).toEqual(["b", "c", "a"])
  })
})

describe("trends/papers", () => {
  it("normalizes DOIs and arXiv IDs cleanly", () => {
    expect(normalizePaperId("https://doi.org/10.48550/arxiv.2510.09023", null)).toBe("2510.09023")
    expect(normalizePaperId("https://doi.org/10.1145/3830454.3832603", null)).toBe("10.1145/3830454.3832603")
    expect(extractArxivIdFromUrl("https://arxiv.org/pdf/2611.27425v2.pdf")).toBe("2611.27425")
  })

  it("evaluates age-adjusted citation threshold", () => {
    const now = Date.parse("2026-12-25T00:00:00Z")
    expect(isHighlyCited(15, "2026-11-14", now)).toBe(true)
    expect(isHighlyCited(5, "2026-11-14", now)).toBe(false)
    expect(isHighlyCited(30, "2026-01-01", now)).toBe(false)
    expect(isHighlyCited(40, "2026-01-01", now)).toBe(true)
  })

  it("reconstructs OpenAlex inverted abstract and parses arXiv cs.CR XML", () => {
    expect(reconstructAbstract({ hello: [0], security: [1], world: [2] })).toBe("hello security world")
    const xml = `<feed>
      <entry>
        <id>http://arxiv.org/abs/2611.27425v1</id>
        <published>2026-11-20T18:00:00Z</published>
        <title>Test Security Paper</title>
        <summary>Abstract text here.</summary>
        <author><name>Alice Kim</name></author>
        <category term="cs.CR" />
      </entry>
      <entry>
        <id>http://arxiv.org/abs/2611.99999v1</id>
        <published>2026-11-20T18:00:00Z</published>
        <title>Non-security Paper</title>
        <summary>Ignore.</summary>
        <category term="math.CO" />
      </entry>
    </feed>`
    const parsed = parseArxivXml(xml)
    expect(parsed).toHaveLength(1)
    expect(parsed[0].id).toBe("2611.27425")
    expect(parsed[0].authors).toEqual(["Alice Kim"])
  })

  it("normalizes signal order and sorts papers by publishedAt desc", () => {
    expect(normalizeSignals(["discussed", "top-venue", "cited", "top-venue"])).toEqual(["top-venue", "cited", "discussed"])
    const sorted = sortPapers([
      { id: "a", publishedAt: "2026-01-01" },
      { id: "b", publishedAt: "2026-11-14" },
    ])
    expect(sorted.map(x => x.id)).toEqual(["b", "a"])
  })
})
