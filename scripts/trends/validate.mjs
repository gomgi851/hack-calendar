import { httpUrl, realDate, kst } from "../lib/news.mjs"
import { TOPICS, readJson } from "./summarize.mjs"

const names = ["projects", "papers", "opinions", "jobs"]
const text = (s, max = 256) => typeof s === "string" && s.trim() && s.length <= max && !/[\p{Cc}\p{Cf}]|<[^>]+>/u.test(s)
const count = n => Number.isSafeInteger(n) && n >= 0
const region = s => ["kr", "global"].includes(s)
const link = s => text(s, 2048) && httpUrl(s)
const instant = s => typeof s === "string" && realDate(s.slice(0, 10)) &&
  /^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(s) && Number.isFinite(Date.parse(s))

export function validate(name, data, now = Date.now()) {
  let at = name
  function check(ok, key) {
    if (!ok) throw Error(at + " " + key + " 오류")
  }
  const today = kst(now).slice(0, 10)
  check(names.includes(name) && Array.isArray(data?.items), "items")
  check(instant(data.updatedAt) && Date.parse(data.updatedAt) <= now, "updatedAt")
  const ids = new Set(), urls = new Set()
  const articles = name === "jobs" || name === "opinions"
  if (articles) check(data.items.length <= 300, "개수")
  let previous = Infinity
  for (const [i, x] of data.items.entries()) {
    at = name + ".items[" + i + "]"
    check(text(x?.id) && !ids.has(x.id), "id")
    ids.add(x.id)
    const canonical = link(x.url)
    check(canonical, "url")
    canonical.hash = ""
    check(!urls.has(canonical.href), "url 중복")
    urls.add(canonical.href)
    check(TOPICS.includes(x.topic), "topic")
    if (!articles) check(text(x.summary, name === "projects" ? 60 : 80) && /[가-힣]/.test(x.summary), "summary")
    if (name === "projects") {
      check(/^[^/\s]+\/[^/\s]+$/.test(x.id), "owner/repo")
      check(count(x.stars) && (x.starsWeek === null || Number.isSafeInteger(x.starsWeek)), "stars")
      check((x.starsWeek ?? -Infinity) <= previous, "starsWeek 정렬")
      previous = x.starsWeek ?? -Infinity
      for (const k of ["language", "license"]) check(x[k] === null || text(x[k]), k)
      for (const k of ["createdAt", "pushedAt"]) check(realDate(x[k]) && x[k] <= today, k)
      continue
    }
    check(text(x.title, 512), "title")
    const date = x.publishedAt
    const ms = realDate(date) ? Date.parse(date + "T00:00:00+09:00") : Date.parse(date)
    check((realDate(date) || instant(date)) && ms <= now && ms <= previous, "publishedAt 날짜·정렬")
    previous = ms
    if (name === "papers") {
      check(Array.isArray(x.authors) && x.authors.every(a => text(a)), "authors")
      check(x.venue === null || text(x.venue), "venue")
      check(x.citations === null || count(x.citations), "citations")
      check(Array.isArray(x.signals) && new Set(x.signals).size === x.signals.length &&
        x.signals.every(s => ["top-venue", "award", "cited", "discussed"].includes(s)), "signals")
    } else {
      check(region(x.region) && text(x.publisher), "region/publisher")
      check(x.author === null || text(x.author), "author")
      check(x.titleKo === null || (text(x.titleKo, 512) && /[가-힣]/.test(x.titleKo) && !/[가-힣]/.test(x.title)), "titleKo")
    }
  }
  if (name !== "jobs") return
  at = "jobs.series"
  check(Array.isArray(data.series) && data.series.length >= 4 && data.series.length <= 8, "개수")
  for (const s of data.series) {
    check(text(s?.id) && !ids.has(s.id), "id")
    ids.add(s.id)
    check(text(s.label) && text(s.unit) && region(s.region), s.id)
    check(text(s.source?.title, 512) && text(s.source.publisher) && link(s.source.url), "source")
    check(Array.isArray(s.points) && s.points.length >= 3, "points")
    let last = ""
    for (const { period, value } of s.points) {
      check(typeof period === "string" && /^\d{4}(-(0[1-9]|1[0-2]))?$/.test(period) &&
        period <= today.slice(0, period.length) && last < period && (!last || last.length === period.length), "period")
      check(Number.isFinite(value), "value")
      last = period
    }
  }
}

export async function validateAll(dir = new URL("../../public/data/trends/", import.meta.url)) {
  for (const name of names) {
    const data = await readJson(new URL(name + ".json", dir), undefined)
    if (data === undefined) continue
    validate(name, data)
    console.log(name, data.items.length, "검증 통과")
  }
}

if (import.meta.main) await validateAll()
