import { readFile, rename, writeFile } from "node:fs/promises"
import { httpUrl, kst, merge, parseFeed, plain } from "./lib/news.mjs"

const feeds = [
  ["보안뉴스", "https://www.boannews.com/rss/S1N2.xml"],
  ["데일리시큐", "https://www.dailysecu.com/rss/allArticle.xml"],
]

async function request(url, headers) {
  const response = await fetch(url, { headers, redirect: "error", signal: AbortSignal.timeout(12000) })
  if (!response.ok) throw Error("HTTP " + response.status)
  return response
}

// 검색 API 특약 2.2~2.4에 따라 Git, CI 로그, RSS 목록에 검색 결과를 저장하지 않는다.
export async function searchNaver(env) {
  if (!env.NAVER_CLIENT_ID || !env.NAVER_CLIENT_SECRET) return
  const url = new URL("https://naverapihub.apigw.ntruss.com/search/v1/news")
  url.search = new URLSearchParams({ query: "개인정보 유출", display: "20", sort: "date" })
  const response = await request(url, {
    "X-NCP-APIGW-API-KEY-ID": env.NAVER_CLIENT_ID,
    "X-NCP-APIGW-API-KEY": env.NAVER_CLIENT_SECRET,
  })
  const { items } = await response.json()
  if (!Array.isArray(items)) throw Error("응답 형식 오류")
  if (process.stdout.isTTY && !env.CI) {
    console.log("NAVER 검색결과")
    for (const item of items) {
      const link = httpUrl(item.originallink) ?? httpUrl(item.link)
      if (link) console.log(plain(item.title), link.href)
    }
  } else console.log("NAVER 검색 성공 (결과 비저장)")
}

export async function collect(file = new URL("../public/data/news.json", import.meta.url), env = process.env) {
  const old = await readFile(file, "utf8").then(JSON.parse).catch(error => {
    if (error.code === "ENOENT") return { items: [], updatedAt: null }
    throw error
  })
  const results = await Promise.allSettled([
    ...feeds.map(async ([name, url]) => parseFeed(await (await request(url)).text(), name)),
    searchNaver(env),
  ])
  const incoming = []
  let successes = 0
  results.forEach((result, index) => {
    const name = feeds[index]?.[0] ?? "NAVER"
    if (result.status === "rejected") {
      console.warn(name, index === feeds.length ? "검색 실패" : result.reason.message)
    } else if (index < feeds.length) {
      successes++
      console.log(name, result.value.count, "→", result.value.items.length)
      incoming.push(...result.value.items)
    }
  })
  if (!successes) throw Error("모든 RSS 수집 실패, 기존 파일 유지")
  const now = Date.now()
  const items = merge([...incoming, ...old.items], now)
  if (old.updatedAt && JSON.stringify(items) === JSON.stringify(old.items)) {
    console.log("변경 없음", items.length)
    return
  }
  const temp = new URL(file.href + "." + process.pid + ".tmp")
  await writeFile(temp, JSON.stringify({ updatedAt: kst(now), items }, null, 2) + "\n")
  await rename(temp, file)
  console.log("저장", items.length)
}

if (import.meta.main) await collect()
