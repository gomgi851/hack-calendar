import { createHash } from "node:crypto"
import { plain } from "../lib/news.mjs"
import { cleanText, guessTopic, httpUrl, kstDate, kstIso, readJson, writeJsonAtomic } from "./summarize.mjs"

const DEFAULT_OUT = new URL("../../public/data/trends/advisories.json", import.meta.url)
const DAY_MS = 86400000
const KEV_DAYS = 90
const KEV_LIMIT = 80

export const KISA_FEEDS = [
  { id: "kisa-notice", kind: "notice", publisher: "KISA 보호나라", url: "https://www.boho.or.kr/kr/rss.do?bbsId=B0000133" },
  { id: "kisa-guide", kind: "guide", publisher: "KISA 보고서·가이드", url: "https://www.boho.or.kr/kr/rss.do?bbsId=B0000127" },
  { id: "kisa-vuln", kind: "vuln", publisher: "KISA 취약점", url: "https://www.boho.or.kr/kr/rss.do?bbsId=B0000302" },
]
export const CISA_KEV_URL = "https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json"

/** 영문 낱말은 앞뒤가 글자가 아닐 때만 맞다. "contains" 속 ai 는 AI 가 아니다 */
const word = (list) => new RegExp(`(?<![a-z])(?:${list})(?![a-z])`, "i")
const TOPIC_RULES = [
  ["ai", word("ai|llm|agent|chatgpt|copilot"), /에이전트|인공지능/],
  ["malware", word("ransomware|malware"), /랜섬웨어|악성코드|트로이목마|백도어/],
  ["cloud", word("cloud|kubernetes|docker|vmware|esxi|vcenter|servicenow|aws|azure"), /클라우드|컨테이너/],
  ["network", word("vpn|router|firewall|gateway|f5|fortinet|ivanti|cisco|palo alto|nac|ztna|ssl"), /방화벽|라우터|스위치|네트워크/],
  ["crypto", word("tls|crypto|cryptographic|keycloak|oauth|sso"), /암호|인증서|양자/],
  ["web", word("chrome|firefox|safari|movable type|wordpress|php|sql|xss|cross-site|cms"), /웹|브라우저/],
  ["privacy", word("privacy"), /개인정보|유출/],
]

export function advisoryTopic(text) {
  const s = String(text ?? "")
  const hit = TOPIC_RULES.find(([, en, ko]) => en.test(s) || ko.test(s))
  if (hit) return hit[0]
  const guess = guessTopic(s)
  return guess === "other" ? "vuln" : guess
}

function summarizeKevAction(row) {
  const raw = cleanText(row.requiredAction || "", 260)
  if (/apply mitigations per vendor instructions|apply mitigations in accordance with vendor instructions/i.test(raw)) {
    const product = cleanText(`${row.vendorProject || ""} ${row.product || ""}`, 60)
    return `${product} 제조사 최신 보안 패치 적용 (미지원 시 제품 사용 중단)`
  }
  if (/discontinue use/i.test(raw)) return "제조사 지원 종료 제품 — 즉시 사용 중단 및 대체"
  return raw || "제조사 최신 보안 업데이트 적용"
}

export function parseKisaRss(xml, feed) {
  if (typeof xml !== "string" || !/<rss\b/i.test(xml)) throw Error("KISA RSS 형식 오류")
  const items = []
  for (const [, raw] of xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)) {
    const field = (name) => plain(raw.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, "i"))?.[1] ?? "")
    const title = cleanText(field("title"), 200)
    const url = httpUrl(field("link"))
    const pubRaw = field("pubDate")
    if (!title || !url) continue
    let publishedAt = ""
    const ymd = pubRaw.match(/(\d{4})-(\d{2})-(\d{2})/)
    if (ymd) publishedAt = `${ymd[1]}-${ymd[2]}-${ymd[3]}`
    else {
      const ms = Date.parse(pubRaw)
      if (Number.isFinite(ms)) publishedAt = kstDate(ms)
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(publishedAt)) continue
    const cve = title.match(/CVE-\d{4}-\d{4,7}/i)?.[0]?.toUpperCase() ?? null
    const id = `kisa-${createHash("sha256").update(url).digest("hex").slice(0, 12)}`
    const action =
      feed.kind === "notice" ? "공지 내 영향 버전 확인 및 최신 보안 패치 즉시 적용"
        : feed.kind === "vuln" ? "영향 장비·소프트웨어 버전 점검 및 패치·접근통제 적용"
          : "보고서 내 침해지표(IoC) 및 보안수칙 점검"
    items.push({
      id,
      url,
      title,
      publisher: feed.publisher,
      region: "kr",
      kind: feed.kind,
      topic: advisoryTopic(title),
      cve,
      vendor: null,
      product: null,
      action,
      dueDate: null,
      ransomware: /랜섬웨어|ransomware/i.test(title),
      publishedAt,
    })
  }
  return items
}

export function parseCisaKev(data, nowMs = Date.now()) {
  const list = Array.isArray(data?.vulnerabilities) ? data.vulnerabilities : null
  if (!list) throw Error("CISA KEV 응답 형식 오류")
  const cutoff = kstDate(nowMs - KEV_DAYS * DAY_MS)
  const today = kstDate(nowMs)
  const items = []
  for (const row of list) {
    const cve = cleanText(row.cveID || "", 32).toUpperCase()
    const publishedAt = String(row.dateAdded || "").slice(0, 10)
    if (!/^CVE-\d{4}-\d{4,7}$/.test(cve) || !/^\d{4}-\d{2}-\d{2}$/.test(publishedAt)) continue
    if (publishedAt < cutoff || publishedAt > today) continue
    const vendor = cleanText(row.vendorProject || "", 60) || null
    const product = cleanText(row.product || "", 80) || null
    const vulnName = cleanText(row.vulnerabilityName || "", 160)
    const title = vulnName || cleanText(`${vendor ?? ""} ${product ?? ""}`, 200)
    const dueDate = /^\d{4}-\d{2}-\d{2}$/.test(String(row.dueDate || "")) ? String(row.dueDate) : null
    const ransomware = String(row.knownRansomwareCampaignUse || "").toLowerCase() === "known"
    items.push({
      id: `kev-${cve.toLowerCase()}`,
      url: `https://nvd.nist.gov/vuln/detail/${cve}`,
      title,
      publisher: "CISA KEV",
      region: "global",
      kind: "kev",
      topic: advisoryTopic(`${vendor ?? ""} ${product ?? ""} ${vulnName}`),
      cve,
      vendor,
      product,
      action: summarizeKevAction(row),
      dueDate,
      ransomware,
      publishedAt,
    })
  }
  return items
    .toSorted((a, b) => b.publishedAt.localeCompare(a.publishedAt) || Number(b.ransomware) - Number(a.ransomware) || a.id.localeCompare(b.id))
    .slice(0, KEV_LIMIT)
}

export function sortAdvisories(items) {
  return items.toSorted((a, b) =>
    b.publishedAt.localeCompare(a.publishedAt) ||
    (a.region === "kr" ? 0 : 1) - (b.region === "kr" ? 0 : 1) ||
    Number(b.ransomware) - Number(a.ransomware) ||
    a.id.localeCompare(b.id),
  )
}

export async function collectAdvisories(options = {}) {
  const outFile = options.outFile ?? DEFAULT_OUT
  const fetchFn = options.fetch ?? fetch
  const nowMs = options.nowMs ?? Date.now()
  const old = await readJson(outFile, { updatedAt: null, items: [] })

  const tasks = [
    ...KISA_FEEDS.map(async (feed) => {
      const res = await fetchFn(feed.url, { headers: { "User-Agent": "hack-calendar" }, signal: AbortSignal.timeout(12000) })
      if (!res.ok) throw Error(`HTTP ${res.status}`)
      return parseKisaRss(await res.text(), feed)
    }),
    (async () => {
      const res = await fetchFn(CISA_KEV_URL, { headers: { "User-Agent": "hack-calendar", Accept: "application/json" }, signal: AbortSignal.timeout(15000) })
      if (!res.ok) throw Error(`CISA KEV HTTP ${res.status}`)
      return parseCisaKev(await res.json(), nowMs)
    })(),
  ]

  const results = await Promise.allSettled(tasks)
  const incoming = []
  let successes = 0
  results.forEach((r, idx) => {
    const label = KISA_FEEDS[idx]?.publisher ?? "CISA KEV"
    if (r.status === "fulfilled") {
      successes++
      console.log(`advisories ${label}: ${r.value.length}건`)
      incoming.push(...r.value)
    } else {
      console.warn(`advisories ${label} 실패:`, r.reason.message)
    }
  })
  if (!successes) throw Error("모든 대응 공지 수집 실패, 기존 파일 유지")

  // 기존 KISA 항목 중 최근 180일 이내 항목은 유지해 RSS 창이 지나도 2026년 최신 공지를 보존
  const keepCutoff = kstDate(nowMs - 180 * DAY_MS)
  const byId = new Map()
  for (const prev of old.items ?? []) {
    if (prev?.region === "kr" && prev.publishedAt >= keepCutoff) byId.set(prev.id, prev)
  }
  for (const item of incoming) byId.set(item.id, item)

  const items = sortAdvisories([...byId.values()]).slice(0, 150)
  if (old.updatedAt && JSON.stringify(items) === JSON.stringify(old.items)) {
    console.log("advisories 변경 없음", items.length)
    return { changed: false, count: items.length }
  }
  await writeJsonAtomic(outFile, { updatedAt: kstIso(nowMs), items })
  console.log(`advisories 저장 ${items.length}건`)
  return { changed: true, count: items.length }
}

if (import.meta.main) await collectAdvisories()
