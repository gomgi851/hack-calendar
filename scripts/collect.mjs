import { readFile, rename, writeFile } from "node:fs/promises"
import { httpUrl, kst, merge, parseFeed, plain } from "./lib/news.mjs"
import { orgNames } from "./lib/rules.mjs"

// 각 매체가 공개한 RSS. 제목, 링크, 시각만 쓴다
const feeds = [
  // 보안 전문지
  ["보안뉴스", "https://www.boannews.com/rss/S1N2.xml"],
  ["보안뉴스", "https://www.boannews.com/rss/allArticle.xml"],
  ["데일리시큐", "https://www.dailysecu.com/rss/allArticle.xml"],
  ["데이터넷", "https://www.datanet.co.kr/rss/allArticle.xml"],
  // 통신사
  ["연합뉴스", "https://www.yna.co.kr/rss/news.xml"],
  ["연합뉴스", "https://www.yna.co.kr/rss/industry.xml"],
  ["연합뉴스", "https://www.yna.co.kr/rss/society.xml"],
  ["연합뉴스", "https://www.yna.co.kr/rss/economy.xml"],
  ["뉴시스", "https://www.newsis.com/RSS/sokbo.xml"],
  ["뉴시스", "https://www.newsis.com/RSS/society.xml"],
  ["뉴시스", "https://www.newsis.com/RSS/industry.xml"],
  ["뉴시스", "https://www.newsis.com/RSS/bank.xml"],
  ["뉴시스", "https://www.newsis.com/RSS/health.xml"],
  // IT
  ["전자신문", "https://rss.etnews.com/Section901.xml"],
  ["전자신문", "https://rss.etnews.com/04046.xml"],
  ["지디넷코리아", "https://zdnet.co.kr/feed/"],
  ["바이라인네트워크", "https://byline.network/feed/"],
  ["블로터", "https://www.bloter.net/rss/allArticle.xml"],
  ["아이뉴스24", "https://www.inews24.com/rss/news_inews.xml"],
  ["아이뉴스24", "https://www.inews24.com/rss/news_it.xml"],
  ["디일렉", "https://www.thelec.kr/rss/allArticle.xml"],
  ["디지털투데이", "https://www.digitaltoday.co.kr/rss/allArticle.xml"],
  ["IT조선", "https://it.chosun.com/rss/allArticle.xml"],
  ["아이티데일리", "http://www.itdaily.kr/rss/allArticle.xml"],
  ["테크월드", "https://www.epnc.co.kr/rss/allArticle.xml"],
  // 유출 공지를 자주 다루는 곳
  ["내외경제TV", "https://www.nbntv.co.kr/rss/allArticle.xml"],
  ["뉴스저널리즘", "https://www.ngetnews.com/rss/allArticle.xml"],
  // 경제
  ["매일경제", "https://www.mk.co.kr/rss/30000001/"],
  ["매일경제", "https://www.mk.co.kr/rss/50300009/"],
  ["한국경제", "https://www.hankyung.com/feed/all-news"],
  ["한국경제", "https://www.hankyung.com/feed/it"],
  ["한국경제", "https://www.hankyung.com/feed/society"],
  ["머니투데이", "https://rss.mt.co.kr/mt_news.xml"],
  ["파이낸셜뉴스", "https://www.fnnews.com/rss/r20/fn_realnews_all.xml"],
  ["아시아경제", "https://www.asiae.co.kr/rss/all.htm"],
  ["서울경제", "https://www.sedaily.com/rss/newsall"],
  ["이데일리", "http://rss.edaily.co.kr/edaily_news.xml"],
  // 종합, 방송
  ["조선일보", "https://www.chosun.com/arc/outboundfeeds/rss/?outputType=xml"],
  ["동아일보", "https://rss.donga.com/total.xml"],
  ["국민일보", "https://www.kmib.co.kr/rss/data/kmibRssAll.xml"],
  ["세계일보", "https://www.segye.com/Articles/RSSList/segye_recent.xml"],
  ["서울신문", "https://www.seoul.co.kr/xml/rss/rss_society.xml"],
  ["SBS", "https://news.sbs.co.kr/news/newsflashRssFeed.do?plink=RSSREADER"],
  ["JTBC", "https://news-ex.jtbc.co.kr/v1/get/rss/newsflesh"],
  ["시사저널", "https://www.sisajournal.com/rss/allArticle.xml"],
  // 업종지
  ["한국대학신문", "https://news.unn.net/rss/allArticle.xml"],
  ["교수신문", "https://www.kyosu.net/rss/allArticle.xml"],
  ["청년의사", "https://www.docdocdoc.co.kr/rss/allArticle.xml"],
  ["블록미디어", "https://www.blockmedia.co.kr/feed"],
  // 추가 검증 피드 (IT·경제·지역·의료·교육·게임·공공)
  ["AI타임스", "https://www.aitimes.com/rss/allArticle.xml"],
  ["테크M", "https://www.techm.kr/rss/allArticle.xml"],
  ["플래텀", "https://platum.kr/feed"],
  ["이투데이", "https://rss.etoday.co.kr/eto/etoday_news_all.xml"],
  ["이코노믹리뷰", "https://www.econovill.com/rss/allArticle.xml"],
  ["파이낸셜투데이", "https://www.ftoday.co.kr/rss/allArticle.xml"],
  ["스트레이트뉴스", "https://www.straightnews.co.kr/rss/allArticle.xml"],
  ["서울파이낸스", "https://www.seoulfn.com/rss/allArticle.xml"],
  ["의협신문", "https://www.doctorsnews.co.kr/rss/allArticle.xml"],
  ["메디파나뉴스", "https://www.medipana.com/rss/allArticle.xml"],
  ["히트뉴스", "https://www.hitnews.co.kr/rss/allArticle.xml"],
  ["의학신문", "https://www.bosa.co.kr/rss/allArticle.xml"],
  ["병원신문", "https://www.khanews.com/rss/allArticle.xml"],
  ["메디컬투데이", "https://www.mdtoday.co.kr/rss/allArticle.xml"],
  ["베리타스알파", "https://www.veritas-a.com/rss/allArticle.xml"],
  ["게임톡", "https://www.gametoc.co.kr/rss/allArticle.xml"],
  ["게임와이", "https://www.gamey.kr/rss/allArticle.xml"],
  ["게임플", "https://www.gameple.co.kr/rss/allArticle.xml"],
  ["강원도민일보", "https://www.kado.net/rss/allArticle.xml"],
  ["전북도민일보", "https://www.domin.co.kr/rss/allArticle.xml"],
  ["대전일보", "https://www.daejonilbo.com/rss/allArticle.xml"],
  ["충청투데이", "https://www.cctoday.co.kr/rss/allArticle.xml"],
  ["인천일보", "https://www.incheonilbo.com/rss/allArticle.xml"],
  ["경남도민일보", "https://www.idomin.com/rss/allArticle.xml"],
  ["KISA(보도자료)", "https://www.kisa.or.kr/rss/402"],
  ["KISA(공지사항)", "https://www.kisa.or.kr/rss/401"],
]

async function request(url, headers = { "User-Agent": "hack-calendar" }) {
  const response = await fetch(url, { headers, redirect: "error", signal: AbortSignal.timeout(12000) })
  if (!response.ok) throw Error("HTTP " + response.status)
  return response
}

/** 오래된 피드는 EUC-KR로 온다 */
async function feedText(url) {
  const bytes = await (await request(url)).arrayBuffer()
  const text = new TextDecoder().decode(bytes)
  return /^[^>]*encoding=["'](?:euc-kr|ks_c_5601)/i.test(text) ? new TextDecoder("euc-kr").decode(bytes) : text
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
  const incidents = await readFile(new URL("../public/data/incidents.json", import.meta.url), "utf8").then(JSON.parse)
  const orgs = orgNames(incidents)
  const results = await Promise.allSettled([
    ...feeds.map(async ([name, url]) => parseFeed(await feedText(url), name, orgs)),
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
