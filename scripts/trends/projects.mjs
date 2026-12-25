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

const DEFAULT_OUT = new URL("../../public/data/trends/projects.json", import.meta.url)
const DEFAULT_HISTORY = new URL("./history/stars.json", import.meta.url)
const TARGET_TOTAL = 50
const MIN_NEW_RATIO = 0.75
const MAX_HISTORY_DAYS = 35
const DAY_MS = 86400000

const EXCLUDE_NAME_RE = /(?:^|[-_/])(awesome|cheatsheet|cheat-sheet|checklist|resources|roadmap|course|courses|tutorial|tutorials|bootcamp|syllabus|textbook|writeup|writeups|ctf-writeup|interview|study-guide|handbook|notes|book|books|papers|list|curated|collection|links|bookmarks|prompts|poc|jailbreak|mimikatz|eladmin)(?:$|[-_/])/i
const EXCLUDE_TEXT_RE = /\b(awesome list|curated list|collection of|study guide|lecture notes|exam prep|certification prep|interview questions|ctf writeup|workshop material|course material|bootcamp|textbook|roadmap|reading list|cheatsheet|cheat sheet|includes thousands of resources|learn [\w ]+ by building|reference only|stealer|infostealer|keylogger|ransomware builder|crypter|fud|botnet|ddos tool|stresser|booter|phishing kit|credential harvester|victim data|leaked data|data breach dump|combo list|crack(?:ed)?|keygen|pirat(?:e|ed)|home security|home assistant|cctv|nvr|camera|edr bypass|shellcode|webshell|proof-of-concept.*exploit|poc exploit|uncensored ai models|security updates only|security built in|agent harness|spring security)\b/i
const SECURITY_RE = /\b(security|cybersecurity|infosec|appsec|devsecops|secops|pentest|pentesting|penetration test|vulnerability|vulnerabilities|cve|fuzz|fuzzer|fuzzing|malware|ransomware|reverse engineer|forensic|dfir|yara|siem|edr|ids|ips|waf|sbom|supply[- ]chain|llm security|ai security|prompt injection|red[- ]team|blue[- ]team|threat|detection|audit|scanner|scanning|static analysis|sast|dast|secret|secrets|sandbox|hardening|post-quantum|cryptograph|zero-trust|osint|attack surface|bug bounty|security agent)\b/i

export function isExcludedRepo(repo) {
  if (!repo || typeof repo !== "object") return true
  if (repo.archived || repo.disabled || repo.fork || repo.is_template || repo.private) return true
  const fullName = String(repo.full_name || "")
  const name = fullName.split("/")[1] || fullName
  const desc = cleanText(repo.description || "", 400)
  const topics = Array.isArray(repo.topics) ? repo.topics.join(" ") : ""
  const combined = `${fullName} ${desc} ${topics}`

  if (!fullName || !fullName.includes("/")) return true
  if (desc.length < 15) return true
  if (EXCLUDE_NAME_RE.test(name)) return true
  if (EXCLUDE_TEXT_RE.test(combined)) return true
  if (!SECURITY_RE.test(combined)) return true
  // Exclude pure resource lists with no code language and no license
  if (!repo.language && !repo.license?.spdx_id) return true
  // Exclude general coding window orchestrators not dedicated to security
  if (/\bcoordinate claude, codex and cursor windows\b/i.test(desc)) return true

  // Suspicious star inflation heuristic: high stars with almost no forks
  const stars = Number(repo.stargazers_count) || 0
  const forks = Number(repo.forks_count) || 0
  if (stars >= 500 && forks <= 2) return true
  if (stars >= 150 && forks === 0) return true

  return false
}

export function dateDaysAgo(days, nowMs = Date.now()) {
  return kstDate(nowMs - days * DAY_MS)
}

export function buildQueries(nowMs = Date.now()) {
  const freshSince = dateDaysAgo(30, nowMs)
  const newSince = dateDaysAgo(90, nowMs)
  const activeSince = dateDaysAgo(30, nowMs)
  const yearSince = dateDaysAgo(365, nowMs)
  return [
    { bucket: "new", q: `(security OR cybersecurity OR appsec OR devsecops OR vulnerability) created:>=${freshSince} stars:>=15` },
    { bucket: "new", q: `("llm security" OR "ai security" OR "prompt injection" OR "mcp security" OR "agent security") created:>=${freshSince} stars:>=10` },
    { bucket: "new", q: `(pentesting OR fuzzing OR "malware analysis" OR dfir OR yara OR "supply chain security") created:>=${freshSince} stars:>=10` },
    { bucket: "new", q: `(security OR cybersecurity OR appsec OR devsecops) created:>=${newSince} stars:>=50` },
    { bucket: "new", q: `("llm security" OR "ai security" OR "prompt injection" OR "mcp security") created:>=${newSince} stars:>=20` },
    { bucket: "new", q: `(pentesting OR vulnerability OR fuzzing OR "supply chain security") created:>=${newSince} stars:>=20` },
    { bucket: "active", q: `(security OR cybersecurity OR vulnerability OR pentesting) pushed:>=${activeSince} created:${yearSince}..${newSince} stars:>=300` },
    { bucket: "active", q: `("llm security" OR "ai security" OR "prompt injection" OR "supply chain security") pushed:>=${activeSince} created:${yearSince}..${newSince} stars:>=150` },
  ]
}

export function pruneHistory(history, todayStr, maxDays = MAX_HISTORY_DAYS) {
  const todayMs = Date.parse(`${todayStr}T00:00:00Z`)
  const out = {}
  for (const [date, map] of Object.entries(history || {})) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !map || typeof map !== "object") continue
    const diffDays = (todayMs - Date.parse(`${date}T00:00:00Z`)) / DAY_MS
    if (diffDays >= 0 && diffDays <= maxDays) out[date] = map
  }
  return out
}

export function computeStarsWeek(id, currentStars, history, todayStr) {
  const todayMs = Date.parse(`${todayStr}T00:00:00Z`)
  let bestDate = null
  let bestDiff = Infinity
  for (const [date, map] of Object.entries(history || {})) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Object.hasOwn(map || {}, id)) continue
    const ageDays = Math.round((todayMs - Date.parse(`${date}T00:00:00Z`)) / DAY_MS)
    if (ageDays >= 7 && ageDays <= 10) {
      const dist = Math.abs(ageDays - 7)
      if (dist < bestDiff) {
        bestDiff = dist
        bestDate = date
      }
    }
  }
  if (!bestDate) return null
  const oldStars = Number(history[bestDate][id])
  if (!Number.isFinite(oldStars)) return null
  return currentStars - oldStars
}

export function sortProjects(items) {
  return items.toSorted((a, b) => {
    const aw = a.starsWeek ?? -Infinity
    const bw = b.starsWeek ?? -Infinity
    if (bw !== aw) return bw - aw
    const ac = a.createdAt ?? ""
    const bc = b.createdAt ?? ""
    if (bc !== ac) return bc.localeCompare(ac)
    if (b.stars !== a.stars) return b.stars - a.stars
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0
  })
}

function repoVelocity(repo, nowMs) {
  const createdMs = Date.parse(repo.created_at)
  const ageDays = Math.max(1, (nowMs - (Number.isFinite(createdMs) ? createdMs : nowMs)) / DAY_MS)
  return (Number(repo.stargazers_count) || 0) / ageDays
}

export function selectProjects(newRepos, activeRepos, nowMs = Date.now(), targetTotal = TARGET_TOTAL) {
  const seen = new Set()
  const dedupe = list => list.filter(r => {
    if (isExcludedRepo(r) || seen.has(r.full_name)) return false
    seen.add(r.full_name)
    return true
  })

  const filteredNew = dedupe(newRepos)
    .toSorted((a, b) => repoVelocity(b, nowMs) - repoVelocity(a, nowMs) || b.stargazers_count - a.stargazers_count)
  const filteredActive = dedupe(activeRepos)
    .toSorted((a, b) => b.stargazers_count - a.stargazers_count)

  // Ensure new projects make up at least 75% of the result (2026 최신 도구 중심)
  const desiredNew = Math.min(filteredNew.length, Math.max(Math.floor(targetTotal * MIN_NEW_RATIO) + 1, 38))
  const chosenNew = filteredNew.slice(0, desiredNew)
  const maxActive = Math.min(filteredActive.length, targetTotal - chosenNew.length, chosenNew.length - 1)
  const chosenActive = filteredActive.slice(0, Math.max(0, maxActive))

  const combined = [...chosenNew, ...chosenActive]
  if (combined.length < targetTotal) {
    const extraNew = filteredNew.slice(chosenNew.length, chosenNew.length + (targetTotal - combined.length))
    combined.push(...extraNew)
  }
  return combined
}

function toProjectDraft(repo, history, todayStr) {
  const id = String(repo.full_name)
  const url = httpUrl(repo.html_url) ?? httpUrl(`https://github.com/${id}`)
  if (!url) return null
  const stars = Math.max(0, Math.round(Number(repo.stargazers_count) || 0))
  const createdAt = String(repo.created_at || "").slice(0, 10)
  const pushedAt = String(repo.pushed_at || "").slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(createdAt) || !/^\d{4}-\d{2}-\d{2}$/.test(pushedAt)) return null
  return {
    id,
    url,
    title: id,
    raw: cleanText(repo.description || "", 400),
    summary: "",
    topic: "other",
    stars,
    starsWeek: computeStarsWeek(id, stars, history, todayStr),
    language: repo.language ? cleanText(String(repo.language), 40) : null,
    license: repo.license?.spdx_id && repo.license.spdx_id !== "NOASSERTION"
      ? cleanText(String(repo.license.spdx_id), 40)
      : null,
    createdAt,
    pushedAt,
  }
}

async function searchGitHub(query, token, fetchFn) {
  const url = new URL("https://api.github.com/search/repositories")
  url.search = new URLSearchParams({ q: query, sort: "stars", order: "desc", per_page: "30" })
  const headers = {
    Accept: "application/vnd.github+json",
    "User-Agent": "hack-calendar",
    "X-GitHub-Api-Version": "2022-11-28",
  }
  if (token) headers.Authorization = `Bearer ${token}`
  const response = await fetchFn(url, { headers, signal: AbortSignal.timeout(15000) })
  if (!response.ok) throw Error(`GitHub HTTP ${response.status}`)
  const data = await response.json()
  if (!Array.isArray(data?.items)) throw Error("GitHub 응답 형식 오류")
  return data.items
}

export async function collectProjects(options = {}) {
  const outFile = options.outFile ?? DEFAULT_OUT
  const historyFile = options.historyFile ?? DEFAULT_HISTORY
  const pendingFile = options.pendingFile
  const env = options.env ?? process.env
  const fetchFn = options.fetch ?? fetch
  const nowMs = options.nowMs ?? Date.now()
  const todayStr = kstDate(nowMs)

  const old = await readJson(outFile, { updatedAt: null, items: [] })
  const oldMap = new Map((old.items || []).map(item => [item.id, item]))
  const history = pruneHistory(await readJson(historyFile, {}), todayStr)
  const pending = await loadPending(pendingFile)

  const queries = buildQueries(nowMs)
  const newRepos = []
  const activeRepos = []
  let successes = 0

  for (const { bucket, q } of queries) {
    try {
      const items = await searchGitHub(q, env.GITHUB_TOKEN, fetchFn)
      successes++
      if (bucket === "new") newRepos.push(...items)
      else activeRepos.push(...items)
    } catch (error) {
      console.warn(`GitHub 검색 실패 (${bucket}):`, error.message)
    }
  }

  if (!successes) throw Error("모든 GitHub 검색 실패, 기존 파일 유지")

  const selected = selectProjects(newRepos, activeRepos, nowMs)
  const drafts = selected.map(r => toProjectDraft(r, history, todayStr)).filter(Boolean)
  if (!drafts.length) throw Error("선별된 프로젝트 없음, 기존 파일 유지")

  // Record today's stars snapshot for all selected repos
  const todaySnap = { ...(history[todayStr] || {}) }
  for (const d of drafts) todaySnap[d.id] = d.stars
  const nextHistory = pruneHistory({ ...history, [todayStr]: todaySnap }, todayStr)
  if (JSON.stringify(nextHistory) !== JSON.stringify(await readJson(historyFile, {}))) {
    await writeJsonAtomic(historyFile, nextHistory)
  }

  // Recompute starsWeek using updated history (today is excluded by ageDays >= 7)
  const nextPendingProjects = await applySummaries(drafts, oldMap, pending.projects, "project", env)
  const items = sortProjects(drafts.map(({ title: _t, raw: _r, ...rest }) => rest))

  if (JSON.stringify(nextPendingProjects) !== JSON.stringify(pending.projects)) {
    await savePending({ ...pending, projects: nextPendingProjects }, pendingFile)
  }

  if (old.updatedAt && JSON.stringify(items) === JSON.stringify(old.items)) {
    console.log("projects 변경 없음", items.length)
    return { changed: false, count: items.length }
  }

  await writeJsonAtomic(outFile, { updatedAt: kstIso(nowMs), items })
  const newCutoff = dateDaysAgo(90, nowMs)
  const newCount = items.filter(i => i.createdAt >= newCutoff).length
  console.log(`projects 저장 ${items.length}건 (신규 90일 이내 ${newCount}건)`)
  return { changed: true, count: items.length, newCount }
}

if (import.meta.main) await collectProjects()
