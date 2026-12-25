import { readFile } from "node:fs/promises"
import { httpUrl, kst, realDate } from "./lib/news.mjs"

const categories = ["finance", "government", "telecom", "medical", "education", "commerce", "other"]
const object = v => v !== null && typeof v === "object" && !Array.isArray(v)
const string = v => typeof v === "string" && !!v.trim()
const iso = /^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/

export function validate(incidents, news, now = Date.now()) {
  const errors = []
  const today = kst(now).slice(0, 10)
  function check(pass, field, reason = "값 오류") {
    if (!pass) errors.push(field + " " + reason)
  }
  function day(value, field) {
    check(realDate(value) && value <= today, field, "YYYY-MM-DD 실재 날짜, 오늘 이하")
  }
  function timestamp(value, field, korean = false) {
    check(string(value) && iso.test(value) && realDate(value.slice(0, 10)) &&
      (!korean || value.endsWith("+09:00")) && Date.parse(value) <= now,
      field, korean ? "현재 이하 ISO 8601 (+09:00)" : "현재 이하 ISO 8601")
  }
  function source(v, path) {
    if (!object(v)) return check(false, path, "객체 필요")
    for (const key of ["title", "publisher"]) check(string(v[key]), path + "." + key)
    check(httpUrl(v.url), path + ".url", "HTTP(S) URL 필요")
  }
  function rows(values, name, visit) {
    if (!Array.isArray(values)) return check(false, name, "배열 필요")
    const ids = new Set()
    let previous = Infinity
    values.forEach((v, i) => {
      const path = name + "[" + i + "]"
      if (!object(v)) return check(false, path, "객체 필요")
      check(!ids.has(v.id), path + ".id", "중복 " + String(v.id))
      ids.add(v.id)
      const time = visit(v, path)
      check(!(time > previous), path, "최신순 정렬 필요")
      previous = time
    })
  }
  rows(incidents, "incidents.json", (v, p) => {
    day(v.date, p + ".date")
    check(string(v.id) && /^\d{4}-\d\d-\d\d-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(v.id) &&
      v.id.startsWith(v.date + "-"), p + ".id", "공개일-영문슬러그 필요")
    for (const key of ["org", "summary", "title"]) check(string(v[key]), p + "." + key)
    if (string(v.summary)) check(v.summary.split(/[.!?。！？]+(?:\s+|$)/u).filter(Boolean).length <= 2,
      p + ".summary", "2문장 초과")
    if (string(v.title)) check([...v.title].length <= 40, p + ".title", "40자 초과")
    check(categories.includes(v.category), p + ".category")
    check(["leak", "ransomware", "ddos", "theft", "intrusion"].includes(v.attack), p + ".attack")
    check(["confirmed", "investigating", "claimed"].includes(v.status), p + ".status")
    if (v.occurredAt !== null) {
      day(v.occurredAt, p + ".occurredAt")
      check(v.occurredAt <= v.date, p + ".occurredAt", "공개일 이후")
    }
    const a = v.affected
    check(a === null || (object(a) && Number.isSafeInteger(a.count) && a.count >= 0 &&
      ["명", "건", "원"].includes(a.unit)), p + ".affected")
    check(Array.isArray(v.sources) && v.sources.length, p + ".sources", "출처 1개 이상 필요")
    if (Array.isArray(v.sources)) v.sources.forEach((s, i) => {
      const path = p + ".sources[" + i + "]"
      source(s, path)
      day(s?.publishedAt, path + ".publishedAt")
    })
    return Date.parse(v.date)
  })
  timestamp(news?.updatedAt, "news.json.updatedAt")
  rows(news?.items, "news.json.items", (v, p) => {
    check(string(v.id) && /^[a-zA-Z0-9_-]+$/.test(v.id), p + ".id")
    source(v, p)
    check(Object.keys(v).every(key => ["id", "title", "publisher", "url", "publishedAt", "category"].includes(key)),
      p, "뉴스에 허용되지 않은 필드")
    timestamp(v.publishedAt, p + ".publishedAt", true)
    check(v.category === null || categories.includes(v.category), p + ".category")
    return Date.parse(v.publishedAt)
  })
  return errors
}

export async function checkLinks(urls) {
  const queue = new Set(urls).values()
  const report = { blocked: [], dead: [], unknown: [] }
  await Promise.all(Array.from({ length: 6 }, async () => {
    for (const url of queue) {
      let type, detail
      try {
        const response = await fetch(url, { signal: AbortSignal.timeout(6500) })
        detail = response.status
        await response.body?.cancel()
        if (response.ok) continue
        type = [403, 429].includes(detail) ? "blocked" : [404, 410].includes(detail) ? "dead" : "unknown"
      } catch (error) {
        detail = error.cause?.code ?? error.name
        type = detail === "ENOTFOUND" ? "dead" : "unknown"
      }
      report[type].push(detail + " " + url)
    }
  }))
  return report
}

if (import.meta.main) {
  const [incidents, news] = await Promise.all(["incidents", "news"].map(async name => {
    const content = await readFile(new URL("../public/data/" + name + ".json", import.meta.url), "utf8")
    try { return JSON.parse(content) }
    catch (e) { throw Error(name + ".json " + e.message) }
  }))
  const errors = validate(incidents, news)
  if (errors.length) {
    console.error(errors.join("\n"))
    process.exitCode = 1
  } else {
    console.log("검증 통과", incidents.length, "사건,", news.items.length, "뉴스")
    if (process.argv.includes("--links")) {
      const report = await checkLinks([...incidents.flatMap(v => v.sources), ...news.items].map(s => s.url))
      for (const [type, rows] of Object.entries(report)) console.log(type, rows.length, rows.join("\n"))
      if (report.dead.length) process.exitCode = 1
    }
  }
}
