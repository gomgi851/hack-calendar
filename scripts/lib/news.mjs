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

// 두 제공처의 RSS 2.0 필드만 읽는다. 외부 엔티티나 본문은 처리하지 않는다.
export function parseFeed(xml, publisher) {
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
    if (!isRelevant(title)) continue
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

export function merge(items, now) {
  const output = [], titles = [], urls = new Set()
  for (const item of items.toSorted((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt) ||
    (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))) {
    const age = now - Date.parse(item.publishedAt)
    if (!(age >= 0 && age <= 400 * 86400000) || !httpUrl(item.url) || urls.has(item.url)) continue
    const key = fingerprint(item.title)
    if (titles.some(other => similar(key, other))) continue
    titles.push(key)
    urls.add(item.url)
    output.push(item)
    if (output.length === 1500) break
  }
  return output
}
