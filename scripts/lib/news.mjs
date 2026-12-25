import { createHash } from "node:crypto"
import { classify, isRelevant } from "./rules.mjs"

const entities = {
  amp: "&", quot: '"', apos: "'", lt: "<", gt: ">", nbsp: " ", middot: "·",
  hellip: "…", lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”", ndash: "–", mdash: "—",
}

function decode(value) {
  return value.replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (raw, key) => {
    if (!key.startsWith("#")) return Object.hasOwn(entities, key) ? entities[key] : raw
    const n = Number(key.slice(1).replace(/^x/i, "0x"))
    return n > 0 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : "�"
  })
}

export function plain(value) {
  return decode(decode(value.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")))
    .replace(/<[^>]*>/g, " ").replace(/[\p{Cc}\p{Cf}\s]+/gu, " ").trim()
}

export function httpUrl(value) {
  if (typeof value !== "string" || !/^https?:\/\/[^\s\\]+$/i.test(value)) return null
  const url = URL.parse(value)
  return url && !url.username && !url.password ? url : null
}

export function kst(ms) {
  return new Date(ms + 9 * 3600000).toISOString().slice(0, 19) + "+09:00"
}

export function realDate(s) {
  return typeof s === "string" && /^\d{4}-\d\d-\d\d$/.test(s) &&
    Number.isFinite(Date.parse(s)) && new Date(s).toISOString().startsWith(s)
}

// RSS 2.0 필드만 읽는다. 외부 엔티티나 본문은 처리하지 않는다.
export function parseFeed(xml, publisher, orgs) {
  if (!/<rss\b/i.test(xml) || !/<\/rss>\s*$/i.test(xml)) throw Error("RSS 형식 오류")
  const rows = [...xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)]
  const items = []
  let valid = 0
  for (const [, row] of rows) {
    const field = name => row.match(new RegExp("<" + name + ">([\\s\\S]*?)</" + name + ">", "i"))?.[1]?.trim() ?? ""
    const title = plain(field("title"))
    const link = httpUrl(decode(field("link").replace(/^<!\[CDATA\[([\s\S]*)\]\]>$/, "$1")))
    const raw = plain(field("pubDate"))
    const local = /^\d{4}-\d\d-\d\d[ T]\d\d:\d\d:\d\d$/.test(raw)
    const time = Date.parse(local ? raw.replace(" ", "T") + "+09:00" : raw)
    if (!title || title.length > 512 || !link || !Number.isFinite(time) || (local && !realDate(raw.slice(0, 10)))) continue
    valid++
    if (!isRelevant(title, orgs)) continue
    link.hash = ""
    const url = link.href
    const id = createHash("sha256").update(url).digest("hex").slice(0, 20)
    items.push({ id, title, publisher, url, publishedAt: kst(time), category: classify(title) })
  }
  if (!valid) throw Error("유효한 RSS 항목 없음")
  return { count: rows.length, items }
}

function fingerprint(title) {
  return title.normalize("NFKC").replace(/^\s*\[[^\]]{1,12}\]/, "")
    .toLowerCase().replace(/[^\p{L}\p{N}]/gu, "")
}

function similar(a, b) {
  if (a === b) return true
  const len = Math.min(a.length, b.length)
  if (len < 14 || Math.abs(a.length - b.length) > len * 0.15) return false
  let start = 0, end = 0
  while (start < len && a[start] === b[start]) start++
  while (start + end < len && a.at(-end - 1) === b.at(-end - 1)) end++
  return start >= 3 && start + end >= Math.max(a.length, b.length) * 0.87 &&
    a.match(/\d+/g)?.join() === b.match(/\d+/g)?.join()
}

// 어느 사고 기사에나 나오는 말은 빼고 견준다. 남는 것은 주로 기관 이름이다
const common = /더존비즈온|개인정보(?:보호위원회|위)?|고객정보|회원정보|주민등록번호|주민번호|계좌번호|전화번호|비밀번호|랜섬웨어|해킹|해커|유출|침해|사고|공격|조직|피해|여파|영향|가능성|정황|의혹|우려|주장|공지|안내|통지|확인|확산|확대|추가|조사|착수|사과|신고|발생|고객|회원|임직원|직원|거래처|홈페이지|서버|시스템|국내|단독|긴급|속보|포함|최대|외부|접근|공식|까지|으로|[만천억명건곳]|\d/g
const bigrams = (key) => {
  const text = key.replace(common, "")
  return new Set(Array.from({ length: Math.max(0, text.length - 1) }, (_, i) => text.slice(i, i + 2)))
}
/** 제목 맨 앞 이름. "[단독] 티오더, 개인정보…" → "티오더" */
const head = (title) => title.replace(/^(?:\s*\[[^\]]*\])+/, "").trim().split(/[\s,·…'"‘’“”]+/).find(Boolean)?.replace(/(?:에서|에게|으로|은|는|이|가|도|의|서)$/, "") ?? ""

/** 여러 매체가 이틀 안에 쓴 같은 사건인가 */
function sameIssue(a, b) {
  if (Math.abs(a.time - b.time) > 2 * 86400000) return false
  let shared = 0
  for (const g of a.grams) if (b.grams.has(g)) shared++
  const dice = (2 * shared) / (a.grams.size + b.grams.size || 1)
  return dice >= (a.head.length >= 3 && a.head === b.head ? 0.2 : 0.5)
}

/** 같은 사건은 먼저 나온 기사 하나만 남긴다 */
export function merge(items, now) {
  const output = [], seen = []
  // 같은 주소는 제목이 고쳐진 최신본을 쓴다
  const latest = new Map()
  for (const item of items) {
    const old = latest.get(item.url)
    if (!old || Date.parse(old.publishedAt) < Date.parse(item.publishedAt)) latest.set(item.url, item)
  }
  for (const item of [...latest.values()].toSorted((a, b) => Date.parse(a.publishedAt) - Date.parse(b.publishedAt) ||
    (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))) {
    const time = Date.parse(item.publishedAt)
    const age = now - time
    if (!(age >= 0 && age <= 400 * 86400000) || !httpUrl(item.url)) continue
    const key = fingerprint(item.title)
    const entry = { time, key, grams: bigrams(key), head: head(item.title) }
    if (seen.some((other) => similar(key, other.key) || sameIssue(entry, other))) continue
    seen.push(entry)
    output.push(item)
  }
  return output.reverse().slice(0, 5000)
}
