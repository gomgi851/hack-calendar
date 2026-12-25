import { plain } from "../lib/news.mjs"
import { accept, article, collect, korea, nist } from "./opinions.mjs"
import { cleanText, guessTopic, httpUrl, kstDate, kstIso, readJson, writeJsonAtomic } from "./summarize.mjs"

const OUT_FILE = new URL("../../public/data/trends/jobs.json", import.meta.url)
const HISTORY_FILE = new URL("./history/jobs-daily.json", import.meta.url)
const BROWSER_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"

const kr = {
  publisher: "과학기술정보통신부·KISIA",
  title: "2025년 정보보호산업 실태조사 결과",
  url: "https://eiec.kdi.re.kr/policy/materialView.do?num=291919",
}
const uk = {
  publisher: "영국 과학혁신기술부(DSIT)",
  title: "Cyber security skills in the UK labour market 2026",
  url: "https://www.gov.uk/government/publications/cyber-security-skills-in-the-uk-labour-market-2026/cyber-security-skills-in-the-uk-labour-market-2026",
}

// 연례 보고서에서 동일 기준으로 나란히 제시한 2023~2025년 값. 표 위치는 docs/trends.md 참조.
function annual(id, label, unit, source, values) {
  return { id, label, unit, region: source === kr ? "kr" : "global", source,
    points: values.map((value, i) => ({ period: String(2023 + i), value })) }
}
export const series = [
  annual("kr-information", "국내 정보보안 종사자", "명", kr, [23947, 23987, 27288]),
  annual("kr-physical", "국내 물리보안 종사자", "명", kr, [36361, 42380, 42097]),
  annual("uk-core", "영국 보안 전담 직무 공고", "건", uk, [48492, 32671, 34932]),
  annual("uk-automation", "영국 보안 공고 중 자동화 기술 요구", "%", uk, [9, 11, 15]),
  annual("uk-pay", "영국 보안 공고 중 급여 미표시", "%", uk, [70, 75, 76]),
  annual("uk-agency", "영국 보안 공고 중 채용 대행사 비율", "%", uk, [42, 33, 26]),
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
  for (let page = 1; page <= 4; page++) {
    const url = `https://jumpit-api.saramin.co.kr/api/positions?jobCategory=10&sort=reg_dt&highlight=false&page=${page}`
    const res = await fetchFn(url, { headers: { "User-Agent": BROWSER_UA, Accept: "application/json" }, signal: AbortSignal.timeout(12000) })
    if (!res.ok) throw Error(`점핏 HTTP ${res.status}`)
    const data = await res.json()
    const rows = data?.result?.positions ?? []
    if (!rows.length) break
    for (const p of rows) {
      const title = cleanText(p.title || "", 160)
      const company = cleanText(p.companyName || "", 80)
      if (!title || !company || PHYSICAL_EXCLUDE_RE.test(title)) continue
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
    if (postings.length >= (data?.result?.totalCount ?? 0)) break
  }
  return postings
}

export async function fetchLinkareer(fetchFn = fetch) {
  const query = `query {
    activities(filterBy: { status: OPEN, activityTypeID: 5, q: "보안" }, pagination: { page: 1, pageSize: 60 }) {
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
  const postings = []
  for (const n of nodes) {
    const rawTitle = cleanText(n.title || "", 160)
    const company = cleanText(n.organizationName || "", 80)
    // "[회사명] 공고제목" 형태에서 앞 중복 제거
    const title = company && rawTitle.startsWith(`[${company}]`) ? rawTitle.slice(company.length + 2).trim() : rawTitle
    if (!title || !company || !isSecurityPosting(rawTitle, true)) continue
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
  return postings
}

export async function fetchRallit(fetchFn = fetch) {
  const postings = []
  for (let page = 1; page <= 2; page++) {
    const url = `https://www.rallit.com/?keyword=${encodeURIComponent("보안")}&pageNumber=${page}`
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
      const title = cleanText(r.title || "", 160)
      const company = cleanText(r.companyName || "", 80)
      if (!title || !company || !isSecurityPosting(title, true)) continue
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

export async function collectJobs(options = {}) {
  const fetchFn = options.fetch ?? fetch
  const nowMs = options.nowMs ?? Date.now()
  const today = kstDate(nowMs)

  // 1) 기존 기사·통계 수집
  await collect("jobs", sources, series)

  // 2) 실시간 국내 보안 채용 공고 수집 (점핏 · 링커리어 · 랠릿)
  const providers = [
    ["점핏", fetchJumpit],
    ["링커리어", fetchLinkareer],
    ["랠릿", fetchRallit],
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

  const current = await readJson(OUT_FILE, { updatedAt: kstIso(nowMs), series, items: [] })
  const postings = ok > 0 ? dedupePostings(raw).slice(0, 180) : (current.postings ?? [])

  // 3) 일별 공고 수 기록 (2026-12부터 실시간 시계열 누적)
  if (ok > 0 && postings.length > 0) {
    const hist = await readJson(HISTORY_FILE, {})
    hist[today] = { total: postings.length, ...bySource }
    await writeJsonAtomic(HISTORY_FILE, hist)
  }

  const next = { ...current, updatedAt: kstIso(nowMs), postings }
  if (JSON.stringify(current.postings) !== JSON.stringify(postings)) {
    await writeJsonAtomic(OUT_FILE, next)
    console.log(`jobs 실시간 공고 저장 ${postings.length}건`)
  }
  return { count: postings.length, bySource }
}

if (import.meta.main) await collectJobs()
