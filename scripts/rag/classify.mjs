import { createHash } from "node:crypto"
import { readFile, rename, writeFile } from "node:fs/promises"
import { GEMINI_MODEL, QUESTIONS, readFacts } from "./facts.mjs"
import {
  STRICT_CATEGORIES,
  assessByRule,
  detectAttack,
  detectCategory,
  detectStatus,
  extractAffected,
  isNewsAssessable,
} from "./rules.mjs"
import { createEmbedder, createHybridIndex, incidentToText } from "./search.mjs"

const ROOT = new URL("../../", import.meta.url)
const INCIDENTS_PATH = new URL("public/data/incidents.json", ROOT)
const NEWS_PATH = new URL("public/data/news.json", ROOT)
const ADVISORIES_PATH = new URL("public/data/trends/advisories.json", ROOT)
const ASSESSMENTS_PATH = new URL("public/data/assessments.json", ROOT)
const CRITERIA_PATH = new URL("./criteria.json", import.meta.url)
const PLAYBOOKS_PATH = new URL("./playbooks.json", import.meta.url)
const CACHE_PATH = new URL("./cache.json", import.meta.url)

/** 무료 한도는 분당 200회·5만 토큰이다. 한 건이 약 600 토큰이라 분당 70건 아래로 보낸다 */
const BATCH = 5
const BATCH_INTERVAL_MS = 4500
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function hashItem(payload) {
  return createHash("sha256").update(JSON.stringify(payload)).digest("hex").slice(0, 16)
}

async function loadJson(url, fallback = null) {
  try {
    return JSON.parse(await readFile(url, "utf8"))
  } catch (err) {
    if (err.code === "ENOENT" && fallback !== null) return fallback
    throw err
  }
}

async function writeJsonAtomic(url, data) {
  const temp = new URL(url.href + "." + process.pid + ".tmp")
  await writeFile(temp, JSON.stringify(data, null, 2) + "\n")
  await rename(temp, url)
}

function playbookToText(p) {
  return `${p.title} ${p.keywords} ${p.report} ${p.steps.join(" ")}`
}

function advisoryToText(a) {
  return [a.title, a.publisher, a.topic, a.cve, a.vendor, a.product, a.action, a.ransomware ? "랜섬웨어" : ""]
    .filter(Boolean)
    .join(" ")
}

function explainSimilar(src, target) {
  const sameCat = src.category && src.category === target.category
  const sameAtk = src.attack && src.attack === target.attack
  if (sameCat && sameAtk) return "같은 분야·공격"
  if (sameAtk) return "같은 공격 유형"
  if (sameCat) return "같은 분야"
  return "유사 침해 패턴"
}

export function buildOutput({ items, allCriteria, allPlaybooks = [], allAdvisories = [], updatedAt = new Date().toISOString() }) {
  const citedCriteria = new Set()
  const citedPlaybooks = new Set()
  const citedAdvisories = new Set()
  for (const entry of Object.values(items)) {
    for (const id of entry.reasons ?? []) citedCriteria.add(id)
    for (const id of entry.playbooks ?? []) citedPlaybooks.add(id)
    for (const id of entry.advisories ?? []) citedAdvisories.add(id)
  }
  const criteriaMap = {}
  for (const c of allCriteria) {
    if (citedCriteria.has(c.id)) criteriaMap[c.id] = { label: c.label, text: c.text }
  }
  const playbookMap = {}
  for (const p of allPlaybooks) {
    if (citedPlaybooks.has(p.id)) playbookMap[p.id] = { title: p.title, report: p.report, steps: p.steps }
  }
  const advisoryMap = {}
  for (const a of allAdvisories) {
    if (citedAdvisories.has(a.id)) {
      advisoryMap[a.id] = {
        title: a.title,
        publisher: a.publisher,
        url: a.url,
        publishedAt: a.publishedAt,
        action: a.action,
        cve: a.cve ?? null,
      }
    }
  }
  return {
    updatedAt,
    items,
    criteria: criteriaMap,
    ...(Object.keys(playbookMap).length ? { playbooks: playbookMap } : {}),
    ...(Object.keys(advisoryMap).length ? { advisories: advisoryMap } : {}),
  }
}

/**
 * 구체적 RAG 판정:
 * 1) 본문 사실 추출 (Gemini Decisions API 또는 규칙) + 기준표(criteria) 판정
 * 2) 하이브리드 검색(BM25 + multilingual-e5-small + RRF)으로 유사 사고·대응 플레이북·2026년 최신 KISA/CISA 공지 연결
 */
async function assess(item, { selfId = null, incidentIndex, playbookIndex, advisoryIndex, allCriteria, apiKey }) {
  const queryText = incidentToText(item)
  const [hits, pbHits, advHits, facts] = await Promise.all([
    incidentIndex.search(queryText, { topK: 3, excludeId: selfId }),
    playbookIndex ? playbookIndex.search(queryText, { topK: 3 }) : [],
    advisoryIndex ? advisoryIndex.search(queryText, { topK: 5 }) : [],
    apiKey ? readFacts(item, { apiKey }).catch((err) => {
      console.warn(`[rag] 모델 응답 없음(${selfId ?? "query"}): ${err.message} → 규칙으로 읽음`)
      return null
    }) : null,
  ])

  const rule = assessByRule(item, allCriteria, facts)
  const { vector, facts: evidence, ...base } = rule

  // 플레이북 선택: 1순위 탐지 벡터 플레이북, 2순위 분야/민감정보/하이브리드 RAG 검색 결과
  const playbooks = []
  const addPb = (id) => {
    if (id && !playbooks.includes(id) && playbooks.length < 2) playbooks.push(id)
  }
  addPb(vector?.playbook)
  if (STRICT_CATEGORIES.has(base.category)) addPb("finance-gov-strict")
  for (const h of pbHits) addPb(h.id)

  // 관련 2026년 최신 대응 공지(KISA 보호나라·CISA KEV) 선별:
  // 해외 벤더 KEV는 해당 제품·제조사가 본문에 언급되거나 랜섬웨어 악용 사건일 때만 연결해 오탐 방지
  const itemText = `${item.org ?? ""} ${item.title ?? ""} ${item.summary ?? ""}`.toLowerCase()
  const advisories = []
  const candidates = advHits.filter((h) => {
    const raw = h.item.raw
    if (base.attack !== "ransomware" && /랜섬웨어\s*분석\s*보고서/.test(raw.title)) return false
    if (raw.region === "kr") return true
    const vendorHit = raw.vendor && raw.vendor.length >= 2 && itemText.includes(raw.vendor.toLowerCase())
    const prodHit = raw.product && raw.product.length >= 3 && itemText.includes(raw.product.toLowerCase())
    const cveHit = raw.cve && itemText.includes(raw.cve.toLowerCase())
    if (vendorHit || prodHit || cveHit) return true
    return base.attack === "ransomware" && raw.ransomware
  })
  const sortedAdv = candidates.sort((a, b) => {
    const scoreOf = (h) => {
      const raw = h.item.raw
      const kr = raw.region === "kr" ? 0.01 : 0
      const ransom = base.attack === "ransomware" && raw.ransomware ? 0.015 : 0
      const vendor = raw.vendor && itemText.includes(raw.vendor.toLowerCase()) ? 0.04 : 0
      const prod = raw.product && itemText.includes(raw.product.toLowerCase()) ? 0.04 : 0
      return h.score + kr + ransom + vendor + prod
    }
    return scoreOf(b) - scoreOf(a)
  })
  for (const h of sortedAdv) {
    if (advisories.length >= 2) break
    advisories.push(h.id)
  }

  const similarMeta = hits.map((h) => ({
    id: h.item.raw.id,
    why: explainSimilar(base, h.item.raw),
  }))

  return {
    failed: Boolean(apiKey && !facts),
    assessment: {
      ...base,
      vector: vector?.label ?? null,
      facts: evidence,
      playbooks,
      advisories,
      similar: similarMeta.map((s) => s.id),
      similarMeta,
      by: facts ? GEMINI_MODEL : "rule",
    },
  }
}

async function runCliSentence(sentence, { incidentIndex, playbookIndex, advisoryIndex, allCriteria, allPlaybooks, allAdvisories, apiKey }) {
  const item = {
    org: null,
    category: detectCategory(sentence, null),
    attack: detectAttack(sentence),
    status: detectStatus(sentence),
    affected: extractAffected(sentence),
    title: sentence,
    summary: "",
  }
  const { assessment: result } = await assess(item, { incidentIndex, playbookIndex, advisoryIndex, allCriteria, apiKey })
  const criteriaById = new Map(allCriteria.map(c => [c.id, c]))
  const playbooksById = new Map(allPlaybooks.map(p => [p.id, p]))
  const advisoriesById = new Map(allAdvisories.map(a => [a.id, a]))
  const incidents = new Map((await loadJson(INCIDENTS_PATH, [])).map(i => [i.id, i]))
  const sevLabel = { major: "중대", caution: "주의", minor: "경미" }[result.severity]
  console.log(`판정: ${sevLabel} (${result.severity}) | 분야: ${result.category} | 공격: ${result.attack} | 패턴: ${result.vector} | 방식: ${result.by}`)
  if (result.facts?.length) {
    console.log("추출 사실:")
    for (const f of result.facts) console.log(`  - ${f}`)
  }
  console.log("근거 기준:")
  for (const id of result.reasons) {
    const c = criteriaById.get(id)
    console.log(`  - ${id} (${c?.label ?? id}): ${c?.text ?? ""}`)
  }
  if (result.playbooks?.length) {
    console.log("권고 대응:")
    for (const id of result.playbooks) {
      const p = playbooksById.get(id)
      if (!p) continue
      console.log(`  * ${p.title} (${p.report})`)
      for (const s of p.steps) console.log(`    - ${s}`)
    }
  }
  if (result.advisories?.length) {
    console.log("관련 최신 대응 공지:")
    for (const id of result.advisories) {
      const a = advisoriesById.get(id)
      if (a) console.log(`  - [${a.publisher} ${a.publishedAt}] ${a.title}`)
    }
  }
  console.log("유사 사건:")
  for (const s of result.similarMeta ?? []) {
    const inc = incidents.get(s.id)
    console.log(`  - ${s.id} (${s.why}): ${inc ? `${inc.org} | ${inc.title}` : s.id}`)
  }
}

export async function main(argv = process.argv.slice(2)) {
  const sentence = argv.join(" ").trim()
  const [incidents, news, allCriteria, allPlaybooks, advisoryFile] = await Promise.all([
    loadJson(INCIDENTS_PATH),
    loadJson(NEWS_PATH, { items: [] }),
    loadJson(CRITERIA_PATH),
    loadJson(PLAYBOOKS_PATH, []),
    loadJson(ADVISORIES_PATH, { items: [] }),
  ])
  const allAdvisories = advisoryFile?.items ?? []
  const apiKey = process.env.GEMINI_API_KEY || ""
  const embedder = await createEmbedder()
  const incidentDocs = incidents.map(i => ({ id: i.id, text: incidentToText(i), raw: i }))
  const playbookDocs = allPlaybooks.map(p => ({ id: p.id, text: playbookToText(p), raw: p }))
  const advisoryDocs = allAdvisories.map(a => ({ id: a.id, text: advisoryToText(a), raw: a }))

  const [incidentIndex, playbookIndex, advisoryIndex] = await Promise.all([
    createHybridIndex(incidentDocs, { embedder }),
    playbookDocs.length ? createHybridIndex(playbookDocs, { embedder }) : null,
    advisoryDocs.length ? createHybridIndex(advisoryDocs, { embedder }) : null,
  ])
  console.log(
    `[rag] 검색 모드: ${incidentIndex.mode} | 생성 모드: ${apiKey ? GEMINI_MODEL : "rule"} | 플레이북 ${playbookDocs.length}종 | 최신공지 ${advisoryDocs.length}건`,
  )

  if (sentence) {
    await runCliSentence(sentence, { incidentIndex, playbookIndex, advisoryIndex, allCriteria, allPlaybooks, allAdvisories, apiKey })
    return
  }

  // 기준·규칙·플레이북·최신공지·검색로직이 바뀌면 RAG 결과 갱신
  const criteriaHash = hashItem([
    "rag-v3",
    allCriteria,
    allPlaybooks,
    allAdvisories.map(a => a.id),
    apiKey ? QUESTIONS : null,
    await readFile(new URL("./rules.mjs", import.meta.url), "utf8").then((s) => s.replace(/\r/g, "")),
  ])
  const modeKey = apiKey ? GEMINI_MODEL : "rule"
  const oldCache = await loadJson(CACHE_PATH, { entries: {} })
  const nextCache = { version: 2, entries: {} }
  const items = {}
  let hits = 0
  let fresh = 0
  let skippedNews = 0
  let pending = 0

  const jobs = incidents.map((inc) => ({ kind: "incident", item: {
    id: inc.id, org: inc.org, category: inc.category, attack: inc.attack,
    status: inc.status, affected: inc.affected, title: inc.title, summary: inc.summary,
  } }))
  for (const n of news.items ?? []) {
    if (!isNewsAssessable(n)) {
      skippedNews++
      continue
    }
    jobs.push({ kind: "news", item: {
      id: n.id,
      org: null,
      category: n.category ?? detectCategory(n.title, null),
      attack: detectAttack(n.title),
      status: detectStatus(n.title),
      affected: extractAffected(n.title),
      title: n.title,
      summary: "",
    } })
  }

  const todo = []
  for (const job of jobs) {
    const { id } = job.item
    job.hash = hashItem({ criteriaHash, modeKey, ...job })
    const cached = oldCache.entries?.[id]
    if (cached?.hash === job.hash) {
      hits++
      nextCache.entries[id] = cached
    } else {
      todo.push(job)
    }
  }
  fresh = todo.length
  const batches = []
  while (todo.length) batches.push(todo.splice(0, BATCH))
  for (const [k, batch] of batches.entries()) {
    const [results] = await Promise.all([
      Promise.all(batch.map(({ item }) => assess(item, { selfId: item.id, incidentIndex, playbookIndex, advisoryIndex, allCriteria, apiKey }))),
      apiKey && k < batches.length - 1 ? sleep(BATCH_INTERVAL_MS) : null,
    ])
    results.forEach(({ failed, assessment }, n) => {
      if (failed) pending++
      nextCache.entries[batch[n].item.id] = { hash: failed ? null : batch[n].hash, assessment }
    })
  }
  const order = Object.fromEntries(jobs.map(({ item }) => [item.id, nextCache.entries[item.id]]))
  nextCache.entries = order
  for (const [id, entry] of Object.entries(order)) items[id] = entry.assessment

  // 내용이 그대로면 시각도 그대로 둔다. 자동 수집이 빈 커밋을 만들지 않게 한다
  const old = await loadJson(ASSESSMENTS_PATH, {})
  let output = buildOutput({ items, allCriteria, allPlaybooks, allAdvisories })
  const same = JSON.stringify([old.items, old.criteria, old.playbooks, old.advisories]) ===
    JSON.stringify([output.items, output.criteria, output.playbooks, output.advisories])
  if (same) output = { ...output, updatedAt: old.updatedAt }
  await Promise.all([
    writeJsonAtomic(CACHE_PATH, nextCache),
    writeJsonAtomic(ASSESSMENTS_PATH, output),
  ])

  const counts = { major: 0, caution: 0, minor: 0 }
  for (const v of Object.values(items)) counts[v.severity] = (counts[v.severity] ?? 0) + 1
  console.log(
    `[rag] 완료: 총 ${Object.keys(items).length}건 (캐시 ${hits}, 신규 ${fresh}, 뉴스 제외 ${skippedNews}, 재시도 대기 ${pending}) | 기준 ${Object.keys(output.criteria).length} · 플레이북 ${Object.keys(output.playbooks ?? {}).length} · 최신공지 ${Object.keys(output.advisories ?? {}).length}`,
  )
  console.log(`[rag] 등급별: 중대 ${counts.major}, 주의 ${counts.caution}, 경미 ${counts.minor}`)
}

if (import.meta.main) await main()
