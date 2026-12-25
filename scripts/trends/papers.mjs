import {
  applySummaries,
  cleanText,
  httpUrl,
  kstDate,
  kstIso,
  loadPending,
  readJson,
  savePending,
  writeJsonAtomic,
} from "./summarize.mjs"

const DEFAULT_OUT = new URL("../../public/data/trends/papers.json", import.meta.url)
const TARGET_TOTAL = 65
const PER_VENUE_LIMIT = 10
const RECENT_ARXIV_LIMIT = 18
const ARXIV_INTERVAL_MS = 3100
const DAY_MS = 86400000
const SIGNAL_ORDER = ["recent", "top-venue", "award", "cited", "discussed"]

export const BIG4_VENUES = [
  { id: "S4210233669", label: "IEEE S&P" },
  { id: "S4306421123", label: "USENIX Security" },
  { id: "S4393917527", label: "ACM CCS" },
  { id: "S4306420590", label: "NDSS" },
]

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))

export function isHighlyCited(citations, publishedAt, nowMs = Date.now()) {
  if (!Number.isFinite(citations) || citations <= 0) return false
  const pubMs = Date.parse(`${publishedAt}T00:00:00Z`)
  if (!Number.isFinite(pubMs)) return false
  const ageMonths = Math.max(1, (nowMs - pubMs) / (30.44 * DAY_MS))
  const threshold = Math.max(10, Math.round(ageMonths * 3))
  return citations >= threshold
}

export function normalizePaperId(rawDoi, arxivId) {
  if (arxivId) return arxivId.replace(/v\d+$/i, "").trim()
  if (typeof rawDoi !== "string" || !rawDoi) return null
  const stripped = rawDoi.replace(/^https?:\/\/(dx\.)?doi\.org\//i, "").trim().toLowerCase()
  const arxivMatch = stripped.match(/^10\.48550\/arxiv\.(\d{4}\.\d{4,5})/i)
  if (arxivMatch) return arxivMatch[1]
  return stripped || null
}

export function reconstructAbstract(invertedIndex) {
  if (!invertedIndex || typeof invertedIndex !== "object") return ""
  const words = []
  for (const [word, positions] of Object.entries(invertedIndex)) {
    if (!Array.isArray(positions)) continue
    for (const pos of positions) {
      if (Number.isInteger(pos) && pos >= 0 && pos < 1500) words[pos] = word
    }
  }
  return cleanText(words.filter(Boolean).join(" "), 600)
}

export function parseArxivXml(xml) {
  if (typeof xml !== "string" || !/<feed\b/i.test(xml)) return []
  const entries = [...xml.matchAll(/<entry\b[^>]*>([\s\S]*?)<\/entry>/gi)]
  const items = []
  for (const [, entry] of entries) {
    const field = name => entry.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, "i"))?.[1] ?? ""
    const rawId = cleanText(field("id"), 200)
    const idMatch = rawId.match(/arxiv\.org\/abs\/(\d{4}\.\d{4,5})(?:v\d+)?/i)
    if (!idMatch) continue
    const categories = [...entry.matchAll(/<category\b[^>]*term="([^"]+)"/gi)].map(m => m[1])
    if (!categories.includes("cs.CR")) continue
    const title = cleanText(field("title"), 220)
    const abstract = cleanText(field("summary"), 600)
    const publishedAt = cleanText(field("published"), 40).slice(0, 10)
    const authors = [...entry.matchAll(/<author\b[^>]*>[\s\S]*?<name>([\s\S]*?)<\/name>[\s\S]*?<\/author>/gi)]
      .map(m => cleanText(m[1], 60))
      .filter(Boolean)
      .slice(0, 6)
    if (!title || !/^\d{4}-\d{2}-\d{2}$/.test(publishedAt)) continue
    items.push({ id: idMatch[1], title, abstract, publishedAt, authors, categories })
  }
  return items
}

export function extractArxivIdFromUrl(url) {
  if (typeof url !== "string") return null
  const m = url.match(/arxiv\.org\/(?:abs|pdf|html)\/(\d{4}\.\d{4,5})(?:v\d+)?/i)
  return m ? m[1] : null
}

export function normalizeSignals(signals) {
  const set = new Set(signals)
  return SIGNAL_ORDER.filter(s => set.has(s))
}

export function sortPapers(items) {
  return items.toSorted((a, b) => {
    if (b.publishedAt !== a.publishedAt) return a.publishedAt < b.publishedAt ? 1 : -1
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0
  })
}

async function fetchJson(url, fetchFn) {
  const response = await fetchFn(url, {
    headers: { "User-Agent": "hack-calendar", Accept: "application/json" },
    signal: AbortSignal.timeout(15000),
  })
  if (!response.ok) throw Error(`HTTP ${response.status}`)
  return response.json()
}

async function fetchOpenAlexVenue(venue, sinceDate, nowMs, fetchFn) {
  const url = new URL("https://api.openalex.org/works")
  url.search = new URLSearchParams({
    filter: `primary_location.source.id:${venue.id},from_publication_date:${sinceDate}`,
    sort: "cited_by_count:desc",
    "per-page": String(PER_VENUE_LIMIT * 2),
    select: "id,doi,title,publication_date,cited_by_count,authorships,abstract_inverted_index,publication_year",
  })
  const data = await fetchJson(url, fetchFn)
  const results = Array.isArray(data?.results) ? data.results : []
  const items = []
  for (const w of results) {
    // OpenAlex가 그리스 문자를 물음표로 잃어버린 제목
    const title = cleanText(w.title || "", 220).replace("Pr????mpt", "Prϵϵmpt")
    const publishedAt = String(w.publication_date || "").slice(0, 10)
    if (!title || !/^\d{4}-\d{2}-\d{2}$/.test(publishedAt)) continue
    if (publishedAt < sinceDate || publishedAt > kstDate(nowMs)) continue
    const id = normalizePaperId(w.doi, null)
    if (!id) continue
    const isArxiv = /^\d{4}\.\d{4,5}$/.test(id)
    const paperUrl = httpUrl(isArxiv ? `https://arxiv.org/abs/${id}` : (w.doi || `https://doi.org/${id}`))
    if (!paperUrl) continue
    const authors = (Array.isArray(w.authorships) ? w.authorships : [])
      .map(a => cleanText(a?.author?.display_name || "", 60))
      .filter(Boolean)
      .slice(0, 6)
    const citations = Number.isFinite(w.cited_by_count) ? w.cited_by_count : null
    const year = w.publication_year || publishedAt.slice(0, 4)
    const signals = ["top-venue"]
    if (isHighlyCited(citations, publishedAt, nowMs)) signals.push("cited")
    items.push({
      id,
      url: paperUrl,
      title,
      raw: reconstructAbstract(w.abstract_inverted_index) || title,
      summary: "",
      topic: "other",
      authors,
      venue: `${venue.label} ${year}`,
      citations,
      signals: normalizeSignals(signals),
      publishedAt,
    })
    if (items.length >= PER_VENUE_LIMIT) break
  }
  return items
}

async function fetchHnArxivIds(sinceMs, fetchFn) {
  const sinceSec = Math.floor(sinceMs / 1000)
  const url = new URL("https://hn.algolia.com/api/v1/search")
  url.search = new URLSearchParams({
    query: "arxiv.org",
    tags: "story",
    numericFilters: `points>=30,created_at_i>${sinceSec}`,
    hitsPerPage: "100",
  })
  const data = await fetchJson(url, fetchFn)
  const hits = Array.isArray(data?.hits) ? data.hits : []
  const byId = new Map()
  for (const hit of hits) {
    const arxivId = extractArxivIdFromUrl(hit?.url)
    if (!arxivId) continue
    const points = Number(hit.points) || 0
    if (!byId.has(arxivId) || byId.get(arxivId) < points) {
      byId.set(arxivId, points)
    }
  }
  return byId
}

async function fetchArxivByIds(ids, fetchFn) {
  if (!ids.length) return []
  const results = []
  for (let i = 0; i < ids.length; i += 25) {
    if (i > 0) await sleep(ARXIV_INTERVAL_MS)
    const chunk = ids.slice(i, i + 25)
    const url = `https://export.arxiv.org/api/query?id_list=${encodeURIComponent(chunk.join(","))}&max_results=${chunk.length}`
    const response = await fetchFn(url, {
      headers: { "User-Agent": "hack-calendar" },
      signal: AbortSignal.timeout(15000),
    })
    if (!response.ok) throw Error(`arXiv HTTP ${response.status}`)
    const xml = await response.text()
    results.push(...parseArxivXml(xml))
  }
  return results
}

async function fetchOpenAlexByArxivIds(ids, fetchFn) {
  if (!ids.length) return new Map()
  const out = new Map()
  for (let i = 0; i < ids.length; i += 20) {
    const chunk = ids.slice(i, i + 20)
    const filter = chunk.map(id => `10.48550/arxiv.${id}`).join("|")
    const url = new URL("https://api.openalex.org/works")
    url.search = new URLSearchParams({
      filter: `doi:${filter}`,
      "per-page": String(chunk.length),
      select: "doi,cited_by_count,primary_location,publication_year",
    })
    try {
      const data = await fetchJson(url, fetchFn)
      for (const w of (data?.results || [])) {
        const id = normalizePaperId(w.doi, null)
        if (!id) continue
        const sourceId = w?.primary_location?.source?.id?.split("/").pop()
        const big4 = BIG4_VENUES.find(v => v.id === sourceId)
        out.set(id, {
          citations: Number.isFinite(w.cited_by_count) ? w.cited_by_count : null,
          venue: big4 ? `${big4.label} ${w.publication_year || ""}`.trim() : null,
          isTopVenue: Boolean(big4),
        })
      }
    } catch (error) {
      console.warn("OpenAlex arXiv 보강 실패:", error.message)
    }
  }
  return out
}

async function fetchRecentArxivDefense(nowMs, fetchFn) {
  const cutoff = kstDate(nowMs - 30 * DAY_MS)
  const today = kstDate(nowMs)
  const q = "cat:cs.CR AND (ti:vulnerability OR ti:defense OR ti:ransomware OR ti:malware OR ti:agent OR ti:llm OR ti:exploit OR ti:patch OR ti:detection OR ti:injection OR ti:supply OR ti:zero-day)"
  const url = `https://export.arxiv.org/api/query?search_query=${encodeURIComponent(q)}&sortBy=submittedDate&sortOrder=descending&max_results=35`
  const response = await fetchFn(url, {
    headers: { "User-Agent": "hack-calendar" },
    signal: AbortSignal.timeout(15000),
  })
  if (!response.ok) throw Error(`arXiv 최신 HTTP ${response.status}`)
  const xml = await response.text()
  return parseArxivXml(xml)
    .filter(a => a.publishedAt >= cutoff && a.publishedAt <= today)
    .slice(0, RECENT_ARXIV_LIMIT)
}

export async function collectPapers(options = {}) {
  const outFile = options.outFile ?? DEFAULT_OUT
  const pendingFile = options.pendingFile
  const env = options.env ?? process.env
  const fetchFn = options.fetch ?? fetch
  const nowMs = options.nowMs ?? Date.now()
  const sinceMs = nowMs - 365 * DAY_MS
  const sinceDate = kstDate(sinceMs)

  const old = await readJson(outFile, { updatedAt: null, items: [] })
  const oldMap = new Map((old.items || []).map(item => [item.id, item]))
  const pending = await loadPending(pendingFile)

  const byId = new Map()
  let successes = 0

  // 1) Big 4 conferences via OpenAlex (top-venue + cited)
  for (const venue of BIG4_VENUES) {
    try {
      const items = await fetchOpenAlexVenue(venue, sinceDate, nowMs, fetchFn)
      successes++
      for (const item of items) {
        if (!byId.has(item.id)) byId.set(item.id, item)
      }
      console.log(`OpenAlex ${venue.label}: ${items.length}`)
    } catch (error) {
      console.warn(`OpenAlex ${venue.label} 실패:`, error.message)
    }
  }

  // 2) Hacker News discussed arXiv cs.CR papers (discussed + optional cited/top-venue)
  try {
    const hnMap = await fetchHnArxivIds(sinceMs, fetchFn)
    const hnIds = [...hnMap.entries()]
      .toSorted((a, b) => b[1] - a[1])
      .map(([id]) => id)
      .slice(0, 50)
    if (hnIds.length) {
      const arxivItems = await fetchArxivByIds(hnIds, fetchFn)
      const enrichedMap = await fetchOpenAlexByArxivIds(arxivItems.map(a => a.id), fetchFn)
      successes++
      let added = 0
      for (const a of arxivItems) {
        if (a.publishedAt < sinceDate || a.publishedAt > kstDate(nowMs)) continue
        const existing = byId.get(a.id)
        if (existing) {
          existing.signals = normalizeSignals([...existing.signals, "discussed"])
          continue
        }
        const meta = enrichedMap.get(a.id)
        const citations = meta?.citations ?? null
        const signals = ["discussed"]
        if (meta?.isTopVenue) signals.push("top-venue")
        if (isHighlyCited(citations, a.publishedAt, nowMs)) signals.push("cited")
        byId.set(a.id, {
          id: a.id,
          url: `https://arxiv.org/abs/${a.id}`,
          title: a.title,
          raw: a.abstract || a.title,
          summary: "",
          topic: "other",
          authors: a.authors,
          venue: meta?.venue ?? null,
          citations,
          signals: normalizeSignals(signals),
          publishedAt: a.publishedAt,
        })
        added++
      }
      console.log(`HN+arXiv cs.CR: +${added} (확인 ${arxivItems.length})`)
    }
  } catch (error) {
    console.warn("HN+arXiv 수집 실패:", error.message)
  }

  // 3) 최근 30일(2026년 12월 등) 최신 arXiv cs.CR 보안·AI보안·취약점 대응 논문
  try {
    await sleep(ARXIV_INTERVAL_MS)
    const recentItems = await fetchRecentArxivDefense(nowMs, fetchFn)
    successes++
    let added = 0
    for (const a of recentItems) {
      const existing = byId.get(a.id)
      if (existing) {
        existing.signals = normalizeSignals([...existing.signals, "recent"])
        continue
      }
      byId.set(a.id, {
        id: a.id,
        url: `https://arxiv.org/abs/${a.id}`,
        title: a.title,
        raw: a.abstract || a.title,
        summary: "",
        topic: "other",
        authors: a.authors,
        venue: "arXiv cs.CR",
        citations: null,
        signals: normalizeSignals(["recent"]),
        publishedAt: a.publishedAt,
      })
      added++
    }
    console.log(`arXiv 최근 30일 cs.CR: +${added}`)
  } catch (error) {
    console.warn("arXiv 최신 수집 실패:", error.message)
  }

  if (!successes) throw Error("모든 논문 수집 실패, 기존 파일 유지")

  // Rank candidates by recency + signal strength & citations, then keep TARGET_TOTAL
  const scorePaper = p =>
    (p.signals.includes("recent") ? 220 : 0) +
    p.signals.length * 100 +
    (p.signals.includes("discussed") ? 80 : 0) +
    (p.signals.includes("top-venue") ? 50 : 0) +
    Math.min(100, p.citations ?? 0)

  const drafts = [...byId.values()]
    .filter(p => p.signals.length > 0)
    .toSorted((a, b) => scorePaper(b) - scorePaper(a) || b.publishedAt.localeCompare(a.publishedAt))
    .slice(0, TARGET_TOTAL)

  if (!drafts.length) throw Error("선별된 논문 없음, 기존 파일 유지")

  const nextPendingPapers = await applySummaries(drafts, oldMap, pending.papers, "paper", env)
  const items = sortPapers(drafts.map(({ raw: _r, ...rest }) => rest))

  if (JSON.stringify(nextPendingPapers) !== JSON.stringify(pending.papers)) {
    await savePending({ ...pending, papers: nextPendingPapers }, pendingFile)
  }

  if (old.updatedAt && JSON.stringify(items) === JSON.stringify(old.items)) {
    console.log("papers 변경 없음", items.length)
    return { changed: false, count: items.length }
  }

  await writeJsonAtomic(outFile, { updatedAt: kstIso(nowMs), items })
  console.log(`papers 저장 ${items.length}건`)
  return { changed: true, count: items.length }
}

if (import.meta.main) await collectPapers()
