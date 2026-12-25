import { plain } from "../lib/news.mjs"
import { accept, article, collect, korea, nist } from "./opinions.mjs"
import { cleanText, guessTopic, httpUrl, kstDate, kstIso, readJson, writeJsonAtomic } from "./summarize.mjs"

const OUT_FILE = new URL("../../public/data/trends/jobs.json", import.meta.url)
const INCIDENTS_FILE = new URL("../../public/data/incidents.json", import.meta.url)
const HISTORY_FILE = new URL("./history/jobs-daily.json", import.meta.url)
const BROWSER_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"

const alio = {
  publisher: "기획재정부 잡알리오",
  title: "공공기관 채용정보시스템 월별 정보통신·보안 공고 집계",
  url: "https://job.alio.go.kr/recruit.do",
}
const cal = {
  publisher: "해킹 달력 집계",
  title: "2026년 국내 해킹 사고 월별 등록 건수",
  url: "https://gomgi851.github.io/hack-calendar/",
}
const indeed = {
  publisher: "Indeed Hiring Lab",
  title: "Indeed Job Postings Tracker by Sector (2020.02=100)",
  url: "https://github.com/hiring-lab/job_postings_tracker",
}
const kosis = {
  publisher: "KOSIS 고용노동부",
  title: "사업체노동력조사 산업별 빈일자리·입직자 (DT_118N_MON066)",
  url: "https://kosis.kr/statHtml/statHtml.do?orgId=118&tblId=DT_118N_MON066",
}

function monthly2026(id, label, unit, region, source, values) {
  return {
    id, label, unit, region, source,
    points: values.map((value, i) => ({ period: `2026-${String(i + 1).padStart(2, "0")}`, value })),
  }
}

// 2026년 월별 보안·IT 채용 추이 (수집 시 KOSIS·잡알리오·Indeed 실시간 갱신, 실패 시 검증된 기준값 유지)
export const series = [
  monthly2026("kr-kosis-si-vac", "국내 SI·보안·시스템관리 빈일자리", "명", "kr", kosis, [766, 963, 582, 615, 737, 778, 675, 834, 973, 981]),
  monthly2026("kr-kosis-it-vac", "국내 정보통신업 전체 빈일자리", "명", "kr", kosis, [4540, 5803, 5746, 5227, 4779, 4725, 4532, 4611, 4769, 4864]),
  monthly2026("kr-kosis-it-hire", "국내 정보통신업 신규 채용(입직)", "명", "kr", kosis, [20229, 17194, 22167, 23969, 15207, 16115, 19391, 17163, 17717, 15538]),
  monthly2026("kr-alio-sec", "국내 공공기관 IT 보안 공고", "건", "kr", alio, [12, 10, 11, 12, 11, 4, 14, 5, 12, 9, 11, 6]),
  monthly2026("kr-alio-share", "공공기관 IT 채용 중 보안 비중", "%", "kr", alio, [12.9, 10.1, 8.5, 12.1, 12.1, 7.4, 12.8, 6.7, 11.4, 11.1, 14.1, 12.2]),
  monthly2026("kr-alio-infosec", "국내 공공기관 정보보호 전담 공고", "건", "kr", alio, [8, 4, 7, 3, 3, 2, 2, 2, 6, 6, 6, 6]),
  monthly2026("kr-incidents-2026", "국내 해킹 사고 (월별 비교)", "건", "kr", cal, [15, 15, 18, 13, 6, 12, 21, 27, 47, 95, 176, 226]),
  monthly2026("us-it-infra", "미국 IT 인프라·운영 채용 지수", "pt", "global", indeed, [65.0, 69.2, 71.5, 69.4, 70.1, 72.0, 72.9, 71.0, 70.3, 70.7, 71.4, 72.9]),
  monthly2026("us-it-systems", "미국 IT 시스템·솔루션 채용 지수", "pt", "global", indeed, [68.3, 74.2, 74.6, 76.7, 76.8, 80.2, 74.6, 75.2, 79.0, 78.5, 79.9, 79.3]),
]

export function reports(data) {
  if (!Array.isArray(data.results) || !data.results.length) throw Error("GOV.UK 응답 오류")
  return data.results.flatMap(row => {
    const title = plain(row.title ?? "")
    if (!/^\/government\/publications\/[\w-]+$/.test(row.link) || !/cyber/i.test(title) ||
      !accept(title, "research", true)) return []
    const item = article(title, "https://www.gov.uk" + row.link, "GOV.UK", "global", Date.parse(row.public_timestamp))
    return item ? [item] : []
  })
}

const sources = [...korea, nist,
  ["보안뉴스", "https://www.boannews.com/rss/S1N3.xml"],
  ["보안뉴스", "https://www.boannews.com/rss/S1N4.xml"],
  ["GOV.UK", "https://www.gov.uk/api/search.json?q=cyber%20security%20skills&count=100&fields=title,link,public_timestamp&filter_format=research", reports],
]

async function fetchAlioMonthCount(year, month, detailCode, keyword, todayStr, fetchFn) {
  const ym = `${year}-${String(month).padStart(2, "0")}`
  const lastDayOfMonth = new Date(Date.UTC(year, month, 0)).getUTCDate()
  const endDay = ym === todayStr.slice(0, 7) ? Number(todayStr.slice(8, 10)) : lastDayOfMonth
  const params = new URLSearchParams({
    s_date: `${year}.${String(month).padStart(2, "0")}.01`,
    e_date: `${year}.${String(month).padStart(2, "0")}.${String(endDay).padStart(2, "0")}`,
    ing: "0",
  })
  if (detailCode) params.set("detail_code", detailCode)
  if (keyword) params.set("keyword", keyword)
  const res = await fetchFn(`https://job.alio.go.kr/recruit.do?${params}`, {
    headers: { "User-Agent": BROWSER_UA },
    signal: AbortSignal.timeout(12000),
  })
  if (!res.ok) throw Error(`잡알리오 HTTP ${res.status}`)
  const html = await res.text()
  const m = html.match(/<td[^>]*>\s*(\d+)\s*<\/td>\s*<td/)
  return m ? Number(m[1]) : 0
}

export async function fetchAlioMonthly2026(nowMs = Date.now(), fetchFn = fetch) {
  const today = kstDate(nowMs)
  const year = 2026
  const maxMonth = today.startsWith("2026-") ? Number(today.slice(5, 7)) : 12
  const months = Array.from({ length: maxMonth }, (_, i) => i + 1)
  const sec = []
  const itAll = []
  const infosec = []
  // 서버 부하를 줄이기 위해 월별로 3건씩 순차 조회
  for (const m of months) {
    const [a, b, c] = await Promise.all([
      fetchAlioMonthCount(year, m, "R600020", "보안", today, fetchFn),
      fetchAlioMonthCount(year, m, "R600020", "", today, fetchFn),
      fetchAlioMonthCount(year, m, "", "정보보호", today, fetchFn),
    ])
    const period = `${year}-${String(m).padStart(2, "0")}`
    sec.push({ period, value: a })
    itAll.push({ period, value: b })
    infosec.push({ period, value: c })
  }
  const share = sec.map((pt, i) => ({
    period: pt.period,
    value: itAll[i].value ? Number(((pt.value / itAll[i].value) * 100).toFixed(1)) : 0,
  }))
  return [
    { id: "kr-alio-sec", label: "국내 공공기관 IT 보안 공고", unit: "건", region: "kr", source: alio, points: sec },
    { id: "kr-alio-share", label: "공공기관 IT 채용 중 보안 비중", unit: "%", region: "kr", source: alio, points: share },
    { id: "kr-alio-infosec", label: "국내 공공기관 정보보호 전담 공고", unit: "건", region: "kr", source: alio, points: infosec },
  ]
}

export async function fetchIndeedMonthly2026(fetchFn = fetch) {
  const url = "https://raw.githubusercontent.com/hiring-lab/job_postings_tracker/master/US/job_postings_by_sector_US.csv"
  const res = await fetchFn(url, { headers: { "User-Agent": "hack-calendar" }, signal: AbortSignal.timeout(15000) })
  if (!res.ok) throw Error(`Indeed CSV HTTP ${res.status}`)
  const lines = (await res.text()).split(/\r?\n/)
  const buckets = {
    "IT Infrastructure, Operations & Support": new Map(),
    "IT Systems & Solutions": new Map(),
  }
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i]
    if (!line.startsWith("2026-")) continue
    // CSV: date,jobcountry,indeed_job_postings_index,variable,display_name
    const m = line.match(/^(2026-\d{2})-\d{2},[^,]+,([\d.]+),total postings,(?:"([^"]+)"|(.+))$/)
    if (!m) continue
    const ym = m[1]
    const val = Number(m[2])
    const sec = (m[3] ?? m[4] ?? "").trim()
    if (!Object.hasOwn(buckets, sec) || !Number.isFinite(val)) continue
    const arr = buckets[sec].get(ym) ?? []
    arr.push(val)
    buckets[sec].set(ym, arr)
  }
  const toPoints = (map) => [...map.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([period, arr]) => ({ period, value: Number((arr.reduce((s, v) => s + v, 0) / arr.length).toFixed(1)) }))
  const infra = toPoints(buckets["IT Infrastructure, Operations & Support"])
  const systems = toPoints(buckets["IT Systems & Solutions"])
  if (infra.length < 3 || systems.length < 3) throw Error("Indeed 2026 월별 데이터 부족")
  return [
    { id: "us-it-infra", label: "미국 IT 인프라·운영 채용 지수", unit: "pt", region: "global", source: indeed, points: infra },
    { id: "us-it-systems", label: "미국 IT 시스템·솔루션 채용 지수", unit: "pt", region: "global", source: indeed, points: systems },
  ]
}

async function buildIncidentMonthly2026(nowMs = Date.now()) {
  const incidents = await readJson(INCIDENTS_FILE, [])
  const today = kstDate(nowMs)
  const maxMonth = today.startsWith("2026-") ? Number(today.slice(5, 7)) : 12
  const counts = new Map()
  for (let m = 1; m <= maxMonth; m++) counts.set(`2026-${String(m).padStart(2, "0")}`, 0)
  for (const inc of incidents) {
    const ym = String(inc?.date || "").slice(0, 7)
    if (counts.has(ym)) counts.set(ym, counts.get(ym) + 1)
  }
  return {
    id: "kr-incidents-2026",
    label: "국내 해킹 사고 (월별 비교)",
    unit: "건",
    region: "kr",
    source: cal,
    points: [...counts.entries()].map(([period, value]) => ({ period, value })),
  }
}

const SECURITY_ROLE_RE = /보안|정보보호|개인정보|security|secops|devsecops|appsec|cloudsec|infosec|ciso|soc|관제|취약점|모의해킹|침해|포렌식|악성코드|랜섬웨어|방화벽|암호|isms|cert|red\s*team|blue\s*team|pentest|zero[\s-]*trust/i
const PHYSICAL_EXCLUDE_RE = /경비|청원경찰|특수경비|시설보안|출입통제원|보안요원|보안검색|방호|미화|주차|안내데스크|경호|수행기사|물리보안\s*요원|보안\s*순찰|안전관리자|산업안전|보건관리|소방/i

export function isSecurityPosting(title, strict = true) {
  const t = cleanText(title || "", 200)
  if (!t || PHYSICAL_EXCLUDE_RE.test(t)) return false
  return strict ? SECURITY_ROLE_RE.test(t) : true
}

function postingTopic(title, skills = []) {
  const s = `${title} ${skills.join(" ")}`
  if (/ai|llm|머신러닝|딥러닝|인공지능|에이전트/i.test(s)) return "ai"
  if (/클라우드|aws|azure|gcp|kubernetes|k8s|docker|devsecops|iam|cloud/i.test(s)) return "cloud"
  if (/악성코드|포렌식|dfir|침해사고|대응|관제|soc|cert|siem|edr|위협/i.test(s)) return "malware"
  if (/모의해킹|취약점|진단|레드팀|red\s*team|pentest|버그바운티|리버스|엔지니어링/i.test(s)) return "vuln"
  if (/개인정보|isms|컴플라이언스|거버넌스|인증심사|정보보호\s*관리|정책|기획/i.test(s)) return "privacy"
  if (/네트워크|방화벽|vpn|ips|ids|tms|nac|ztna|인프라|시스템/i.test(s)) return "network"
  if (/웹|앱|모바일|appsec|android|ios|api/i.test(s)) return "web"
  if (/암호|pki|인증|sso|oauth|블록체인|양자/i.test(s)) return "crypto"
  return guessTopic(s)
}

const REGION_MAP = {
  GANGNAM: "서울 강남", SEOCHO: "서울 서초", SONGPA: "서울 송파", YEONGDEUNGPO: "서울 영등포",
  MAPO: "서울 마포", JUNG: "서울 중구", JONGNO: "서울 종로", SEONGDONG: "서울 성동",
  YONGSAN: "서울 용산", GURO: "서울 구로", GEUMCHEON: "서울 금천", GANGSEO: "서울 강서",
  SEONGNAM: "경기 성남", PANGYO: "경기 판교", SUWON: "경기 수원", YONGIN: "경기 용인",
  ANYANG: "경기 안양", GWACHEON: "경기 과천", INCHEON: "인천", BUSAN: "부산", DAEJEON: "대전",
  SEOUL: "서울", GYEONGGI: "경기",
}

function formatJumpitCareer(p) {
  const title = String(p.title || "")
  const expTitle = /경력|시니어|책임|선임|팀장|리드/i.test(title) && !/신입|인턴|무관/.test(title)
  if (p.newcomer && (!p.maxCareer || p.maxCareer === 0)) {
    return expTitle ? { career: "경력", experience: "experienced" } : { career: "신입", experience: "newcomer" }
  }
  if (p.newcomer && p.maxCareer > 0) return { career: `신입·경력 ~${p.maxCareer}년`, experience: "any" }
  if (p.minCareer > 0 && p.maxCareer > 0) return { career: `경력 ${p.minCareer}~${p.maxCareer}년`, experience: "experienced" }
  if (p.minCareer > 0) return { career: `경력 ${p.minCareer}년+`, experience: "experienced" }
  return { career: "경력 무관", experience: "any" }
}

function formatRallitCareer(levels = []) {
  const set = new Set(Array.isArray(levels) ? levels : [])
  const hasNew = set.has("NEWCOMER") || set.has("INTERN")
  const hasExp = set.has("JUNIOR") || set.has("MIDDLE") || set.has("SENIOR") || set.has("LEAD")
  if (hasNew && !hasExp) return { career: "신입", experience: "newcomer" }
  if (hasNew && hasExp) return { career: "신입·경력", experience: "any" }
  if (set.has("SENIOR") || set.has("LEAD")) return { career: "시니어·리드", experience: "experienced" }
  if (set.has("MIDDLE")) return { career: "경력(미들)", experience: "experienced" }
  if (set.has("JUNIOR")) return { career: "주니어", experience: "experienced" }
  return { career: "경력 무관", experience: "any" }
}

function formatLinkareerCareer(title, jobTypes = []) {
  const s = `${title} ${(jobTypes || []).join(" ")}`
  const hasNew = /신입|인턴|주니어|채용연계|INTERN|NEW/i.test(s)
  const hasExp = /경력|시니어|과장|차장|대리|팀장|SENIOR|EXPERIENCED/i.test(s)
  if (hasNew && !hasExp) return { career: "신입·인턴", experience: "newcomer" }
  if (hasNew && hasExp) return { career: "신입·경력", experience: "any" }
  if (hasExp) return { career: "경력", experience: "experienced" }
  return { career: "경력 무관", experience: "any" }
}

export async function fetchJumpit(fetchFn = fetch) {
  const postings = []
  const seenIds = new Set()
  const queries = [
    { param: "jobCategory=10", maxPages: 6, strict: false },
    { param: `keyword=${encodeURIComponent("정보보안")}`, maxPages: 8, strict: true },
    { param: `keyword=${encodeURIComponent("정보보호")}`, maxPages: 8, strict: true },
    { param: `keyword=${encodeURIComponent("security")}`, maxPages: 6, strict: true },
    { param: `keyword=${encodeURIComponent("관제")}`, maxPages: 3, strict: true },
    { param: `keyword=${encodeURIComponent("취약점")}`, maxPages: 3, strict: true },
  ]
  for (const { param, maxPages, strict } of queries) {
    for (let page = 1; page <= maxPages; page++) {
      const url = `https://jumpit-api.saramin.co.kr/api/positions?${param}&sort=reg_dt&highlight=false&page=${page}`
      const res = await fetchFn(url, { headers: { "User-Agent": BROWSER_UA, Accept: "application/json" }, signal: AbortSignal.timeout(12000) })
      if (!res.ok) throw Error(`점핏 HTTP ${res.status}`)
      const data = await res.json()
      const rows = data?.result?.positions ?? []
      if (!rows.length) break
      for (const p of rows) {
        if (seenIds.has(p.id)) continue
        const title = cleanText(p.title || "", 160)
        const company = cleanText(p.companyName || "", 80)
        if (!title || !company || !isSecurityPosting(title, strict)) continue
        seenIds.add(p.id)
        const skills = (Array.isArray(p.techStacks) ? p.techStacks : []).map(s => cleanText(String(s), 40)).filter(Boolean).slice(0, 6)
        const { career, experience } = formatJumpitCareer(p)
        const deadline = p.alwaysOpen ? null : /^\d{4}-\d{2}-\d{2}/.test(String(p.closedAt || "")) ? String(p.closedAt).slice(0, 10) : null
        postings.push({
          id: `jumpit-${p.id}`,
          title,
          company,
          url: `https://jumpit.saramin.co.kr/position/${p.id}`,
          source: "점핏",
          career,
          experience,
          location: cleanText(Array.isArray(p.locations) ? p.locations[0] || "" : "", 40) || null,
          deadline,
          skills,
          topic: postingTopic(title, skills),
        })
      }
      if (rows.length < 16) break
    }
  }
  return postings
}

export async function fetchLinkareer(fetchFn = fetch) {
  const postings = []
  const seenIds = new Set()
  for (const kw of ["보안", "정보보호", "security"]) {
    const query = `query {
      activities(filterBy: { status: OPEN, activityTypeID: 5, q: ${JSON.stringify(kw)} }, pagination: { page: 1, pageSize: 80 }) {
        totalCount
        nodes { id title organizationName recruitCloseAt jobTypes }
      }
    }`
    const res = await fetchFn("https://api.linkareer.com/graphql", {
      method: "POST",
      headers: {
        "User-Agent": BROWSER_UA,
        "Content-Type": "application/json",
        Origin: "https://linkareer.com",
        Referer: "https://linkareer.com/",
      },
      body: JSON.stringify({ query }),
      signal: AbortSignal.timeout(12000),
    })
    if (!res.ok) throw Error(`링커리어 HTTP ${res.status}`)
    const data = await res.json()
    const nodes = data?.data?.activities?.nodes ?? []
    for (const n of nodes) {
      if (seenIds.has(n.id)) continue
      const rawTitle = cleanText(n.title || "", 160)
      const company = cleanText(n.organizationName || "", 80)
      const title = company && rawTitle.startsWith(`[${company}]`) ? rawTitle.slice(company.length + 2).trim() : rawTitle
      if (!title || !company || !isSecurityPosting(rawTitle, true)) continue
      seenIds.add(n.id)
      const { career, experience } = formatLinkareerCareer(rawTitle, n.jobTypes)
      const closeMs = Number(n.recruitCloseAt)
      const deadline = Number.isFinite(closeMs) && closeMs > 0 && closeMs < 3e12 ? kstDate(closeMs) : null
      postings.push({
        id: `linkareer-${n.id}`,
        title,
        company,
        url: `https://linkareer.com/activity/${n.id}`,
        source: "링커리어",
        career,
        experience,
        location: null,
        deadline,
        skills: [],
        topic: postingTopic(title),
      })
    }
  }
  return postings
}

export async function fetchRallit(fetchFn = fetch) {
  const postings = []
  const seenIds = new Set()
  for (const [kw, maxPages] of [["보안", 4], ["정보보호", 2], ["정보보안", 2], ["security", 3]]) {
    for (let page = 1; page <= maxPages; page++) {
      const url = `https://www.rallit.com/?keyword=${encodeURIComponent(kw)}&pageNumber=${page}`
      const res = await fetchFn(url, { headers: { "User-Agent": BROWSER_UA }, signal: AbortSignal.timeout(12000) })
      if (!res.ok) throw Error(`랠릿 HTTP ${res.status}`)
      const html = await res.text()
      const m = html.match(/<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/)
      if (!m) break
      const nextData = JSON.parse(m[1])
      const queries = nextData?.props?.pageProps?.dehydratedState?.queries ?? []
      const rows = queries.map(q => q?.state?.data?.data?.items).find(arr => Array.isArray(arr) && arr.length) ?? []
      if (!rows.length) break
      for (const r of rows) {
        if (seenIds.has(r.id)) continue
        const title = cleanText(r.title || "", 160)
        const company = cleanText(r.companyName || "", 80)
        if (!title || !company || !isSecurityPosting(title, true)) continue
        seenIds.add(r.id)
        const link = httpUrl(r.url) ?? `https://www.rallit.com/positions/${r.id}`
        const { career, experience } = formatRallitCareer(r.jobLevels)
        const ended = String(r.endedAt || "")
        const deadline = /^\d{4}-\d{2}-\d{2}/.test(ended) && !ended.startsWith("9999") ? ended.slice(0, 10) : null
        const skills = (Array.isArray(r.jobSkillKeywords) ? r.jobSkillKeywords : []).map(s => cleanText(String(s), 40)).filter(Boolean).slice(0, 6)
        postings.push({
          id: `rallit-${r.id}`,
          title,
          company,
          url: link,
          source: "랠릿",
          career,
          experience,
          location: REGION_MAP[r.addressRegion] ?? null,
          deadline,
          skills,
          topic: postingTopic(title, skills),
        })
      }
      if (rows.length < 40) break
    }
  }
  return postings
}

export async function fetchSaramin(fetchFn = fetch, apiKey = process.env.SARAMIN_ACCESS_KEY) {
  if (!apiKey) return []
  const postings = []
  const seenIds = new Set()
  for (const kw of ["정보보안", "정보보호", "보안관제", "모의해킹"]) {
    for (let start = 0; start < 3; start++) {
      const params = new URLSearchParams({
        "access-key": apiKey,
        keywords: kw,
        count: "110",
        start: String(start),
        sort: "pd",
      })
      const res = await fetchFn(`https://oapi.saramin.co.kr/job-search?${params}`, {
        headers: { Accept: "application/json", "User-Agent": "hack-calendar" },
        signal: AbortSignal.timeout(12000),
      })
      if (!res.ok) throw Error(`사람인 HTTP ${res.status}`)
      const data = await res.json()
      const jobs = data?.jobs?.job ?? []
      if (!jobs.length) break
      for (const j of jobs) {
        if (seenIds.has(j.id)) continue
        const title = cleanText(j?.position?.title || "", 160)
        const company = cleanText(j?.company?.detail?.name || "", 80)
        const url = httpUrl(j?.url)
        if (!title || !company || !url || !isSecurityPosting(title, true)) continue
        seenIds.add(j.id)
        const expCode = Number(j?.position?.["experience-level"]?.code)
        const career = cleanText(j?.position?.["experience-level"]?.name || "경력 무관", 40)
        const experience = expCode === 1 ? "newcomer" : expCode === 2 ? "experienced" : "any"
        const expTs = Number(j?.["expiration-timestamp"])
        const deadline = Number.isFinite(expTs) && expTs > 0 && expTs < 3e9 ? kstDate(expTs * 1000) : null
        const loc = cleanText((j?.position?.location?.name || "").split(",")[0].replaceAll("&gt;", " "), 40) || null
        postings.push({
          id: `saramin-${j.id}`,
          title,
          company,
          url,
          source: "사람인",
          career,
          experience,
          location: loc,
          deadline,
          skills: [],
          topic: postingTopic(title),
        })
      }
      if (jobs.length < 110) break
    }
  }
  return postings
}

export function dedupePostings(list) {
  const seen = new Set()
  const out = []
  for (const p of list) {
    const key = `${p.company.replace(/\(주\)|주식회사|\s+/g, "").toLowerCase()}::${p.title.replace(/\s+/g, "").toLowerCase()}`
    if (seen.has(key)) continue
    seen.add(key)
    out.push(p)
  }
  return out
}

export async function fetchKosisMonthly2026(apiKey = process.env.KOSIS_API_KEY, fetchFn = fetch) {
  if (!apiKey) return null
  const query = async (params) => {
    const url = "https://kosis.kr/openapi/Param/statisticsParameterData.do?" + new URLSearchParams({
      method: "getList", apiKey, format: "json", jsonVD: "Y", ...params,
    })
    const res = await fetchFn(url, { headers: { "User-Agent": "hack-calendar" }, signal: AbortSignal.timeout(15000) })
    if (!res.ok) throw Error(`KOSIS HTTP ${res.status}`)
    const data = await res.json()
    if (!Array.isArray(data)) throw Error("KOSIS 응답 형식 오류")
    return data
  }

  const [monRows, occRows] = await Promise.all([
    query({
      orgId: "118",
      tblId: "DT_118N_MON066",
      objL1: "260225INDUSTRY_11SJ+260225INDUSTRY_11SJ62",
      objL2: "13102732820SIZES.0",
      itmId: "16118MF_5+16118MF_8",
      prdSe: "M",
      startPrdDe: "202601",
      endPrdDe: "202612",
    }),
    query({
      orgId: "118",
      tblId: "DT_118N_DEN062",
      objL1: "15118REG2012_00",
      objL2: "13102110322SIZES.00",
      objL3: "keco2026_134",
      itmId: "13103110322DD_2+13103110322DD_3+13103110322DD_4+13103110322DD_7",
      prdSe: "H",
      startPrdDe: "202601",
      endPrdDe: "202602",
    }).catch(() => []),
  ])

  const collectPts = (indCode, itmId) => monRows
    .filter(r => r.C1 === indCode && r.ITM_ID === itmId && /^\d{6}$/.test(String(r.PRD_DE || "")))
    .map(r => ({ period: `${r.PRD_DE.slice(0, 4)}-${r.PRD_DE.slice(4, 6)}`, value: Number(r.DT) }))
    .filter(p => Number.isFinite(p.value))
    .sort((a, b) => a.period.localeCompare(b.period))

  const siVac = collectPts("260225INDUSTRY_11SJ62", "16118MF_5")
  const itVac = collectPts("260225INDUSTRY_11SJ", "16118MF_5")
  const itHire = collectPts("260225INDUSTRY_11SJ", "16118MF_8")
  if (siVac.length < 3 || itVac.length < 3 || itHire.length < 3) throw Error("KOSIS 2026 월별 데이터 부족")

  const kosisSeries = [
    { id: "kr-kosis-si-vac", label: "국내 SI·보안·시스템관리 빈일자리", unit: "명", region: "kr", source: kosis, points: siVac },
    { id: "kr-kosis-it-vac", label: "국내 정보통신업 전체 빈일자리", unit: "명", region: "kr", source: kosis, points: itVac },
    { id: "kr-kosis-it-hire", label: "국내 정보통신업 신규 채용(입직)", unit: "명", region: "kr", source: kosis, points: itHire },
  ]

  // 직종 134 (네트워크 시스템 개발자 및 정보보안 전문가) 최신 반기 요약
  let occupation = null
  if (occRows.length) {
    const latest = [...new Set(occRows.map(r => r.PRD_DE))].sort().at(-1)
    const inLatest = occRows.filter(r => r.PRD_DE === latest)
    const val = (id) => {
      const n = Number(inLatest.find(r => r.ITM_ID === id)?.DT)
      return Number.isFinite(n) ? n : null
    }
    const openings = val("13103110322DD_2")
    const hired = val("13103110322DD_3")
    const unfilled = val("13103110322DD_4")
    const planned = val("13103110322DD_7")
    if (openings !== null && hired !== null) {
      occupation = {
        period: `${latest.slice(0, 4)}년 ${latest.endsWith("01") ? "상반기" : "하반기"}`,
        label: "네트워크·정보보안 전문가 (직종 134)",
        openings,
        hired,
        unfilled: unfilled ?? 0,
        planned: planned ?? 0,
        sourceUrl: "https://kosis.kr/statHtml/statHtml.do?orgId=118&tblId=DT_118N_DEN062",
      }
    }
  }
  return { kosisSeries, occupation }
}

export async function collectJobs(options = {}) {
  const fetchFn = options.fetch ?? fetch
  const nowMs = options.nowMs ?? Date.now()
  const today = kstDate(nowMs)

  // 1) 2026년 1~12월 월별 보안·IT 채용 추이 집계 (KOSIS + 잡알리오 + 해킹 달력 + Indeed Hiring Lab)
  const [kosisRes, alioRes, indeedRes, incSeries] = await Promise.all([
    fetchKosisMonthly2026(process.env.KOSIS_API_KEY, fetchFn).catch((e) => { console.warn("KOSIS 월별 집계 실패:", e.message); return null }),
    fetchAlioMonthly2026(nowMs, fetchFn).catch((e) => { console.warn("잡알리오 월별 집계 실패:", e.message); return null }),
    fetchIndeedMonthly2026(fetchFn).catch((e) => { console.warn("Indeed 월별 집계 실패:", e.message); return null }),
    buildIncidentMonthly2026(nowMs),
  ])
  const liveSeries = [
    ...(kosisRes?.kosisSeries ?? series.slice(0, 3)),
    ...(alioRes ?? series.slice(3, 6)),
    incSeries,
    ...(indeedRes ?? series.slice(7, 9)),
  ]

  // 2) 관련 기사·보고서 + 월별 추이 저장
  await collect("jobs", sources, liveSeries)

  // 3) 실시간 진행 중인 국내 보안 공고 (점핏 · 링커리어 · 랠릿 + 키 있을 시 사람인 Open API)
  const providers = [
    ["점핏", fetchJumpit],
    ["링커리어", fetchLinkareer],
    ["랠릿", fetchRallit],
    ...(process.env.SARAMIN_ACCESS_KEY ? [["사람인", fetchSaramin]] : []),
  ]
  const results = await Promise.allSettled(providers.map(([, fn]) => fn(fetchFn)))
  const raw = []
  const bySource = {}
  let ok = 0
  results.forEach((r, idx) => {
    const name = providers[idx][0]
    if (r.status === "fulfilled") {
      ok++
      bySource[name] = r.value.length
      console.log(`jobs ${name}: ${r.value.length}건`)
      raw.push(...r.value)
    } else {
      console.warn(`jobs ${name} 실패:`, r.reason.message)
    }
  })

  const current = await readJson(OUT_FILE, { updatedAt: kstIso(nowMs), series: liveSeries, items: [] })
  const postings = ok > 0 ? dedupePostings(raw).slice(0, 1000) : (current.postings ?? [])
  const occupation = kosisRes?.occupation ?? current.occupation ?? null

  if (ok > 0 && postings.length > 0) {
    const hist = await readJson(HISTORY_FILE, {})
    hist[today] = { total: postings.length, ...bySource }
    await writeJsonAtomic(HISTORY_FILE, hist)
  }

  const next = { ...current, updatedAt: kstIso(nowMs), series: liveSeries, ...(occupation ? { occupation } : {}), postings }
  if (JSON.stringify([current.series, current.occupation, current.postings]) !== JSON.stringify([liveSeries, occupation, postings])) {
    await writeJsonAtomic(OUT_FILE, next)
    console.log(`jobs 2026 월별 추이(${liveSeries.length}개) + 실시간 공고(${postings.length}건) 저장`)
  }
  return { series: liveSeries.length, postings: postings.length, bySource }
}

if (import.meta.main) await collectJobs()
