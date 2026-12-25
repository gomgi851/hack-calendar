import { createHash } from "node:crypto"
import { readFile, rename, writeFile } from "node:fs/promises"
import { GEMINI_MODEL, QUESTIONS, readFacts } from "./facts.mjs"
import {
  CATEGORIES,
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
const ASSESSMENTS_PATH = new URL("public/data/assessments.json", ROOT)
const CRITERIA_PATH = new URL("./criteria.json", import.meta.url)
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

export function buildOutput({ items, allCriteria, updatedAt = new Date().toISOString() }) {
  const cited = new Set()
  for (const entry of Object.values(items)) {
    for (const id of entry.reasons ?? []) cited.add(id)
  }
  const criteriaMap = {}
  for (const c of allCriteria) {
    if (cited.has(c.id)) criteriaMap[c.id] = { label: c.label, text: c.text }
  }
  return { updatedAt, items, criteria: criteriaMap }
}

/** 사실을 읽어 기준표로 판정하고 비슷한 사건을 붙인다. 모델이 답하지 못하면 정규식으로 읽는다 */
async function assess(item, { selfId = null, incidentIndex, allCriteria, apiKey }) {
  const [hits, facts] = await Promise.all([
    incidentIndex.search(incidentToText(item), { topK: 3, excludeId: selfId }),
    apiKey ? readFacts(item, { apiKey }).catch((err) => {
      console.warn(`[rag] 모델 응답 없음(${selfId ?? "query"}): ${err.message} → 규칙으로 읽음`)
      return null
    }) : null,
  ])
  return {
    failed: Boolean(apiKey && !facts),
    assessment: { ...assessByRule(item, allCriteria, facts), similar: hits.map((h) => h.item.raw.id), by: facts ? GEMINI_MODEL : "rule" },
  }
}

async function runCliSentence(sentence, { incidentIndex, allCriteria, apiKey }) {
  const item = {
    org: null,
    category: detectCategory(sentence, null),
    attack: detectAttack(sentence),
    status: detectStatus(sentence),
    affected: extractAffected(sentence),
    title: sentence,
    summary: "",
  }
  const { assessment: result } = await assess(item, { incidentIndex, allCriteria, apiKey })
  const criteriaById = new Map(allCriteria.map(c => [c.id, c]))
  const incidents = new Map(
    (await loadJson(INCIDENTS_PATH, [])).map(i => [i.id, i]),
  )
  const sevLabel = { major: "중대", caution: "주의", minor: "경미" }[result.severity]
  console.log(`판정: ${sevLabel} (${result.severity}) | 분야: ${result.category} | 공격: ${result.attack} | 방식: ${result.by}`)
  console.log("근거 기준:")
  for (const id of result.reasons) {
    const c = criteriaById.get(id)
    console.log(`  - ${id} (${c?.label ?? id}): ${c?.text ?? ""}`)
  }
  console.log("유사 사건:")
  for (const id of result.similar) {
    const inc = incidents.get(id)
    console.log(`  - ${id}: ${inc ? `${inc.org} | ${inc.title}` : id}`)
  }
}

export async function main(argv = process.argv.slice(2)) {
  const sentence = argv.join(" ").trim()
  const [incidents, news, allCriteria] = await Promise.all([
    loadJson(INCIDENTS_PATH),
    loadJson(NEWS_PATH, { items: [] }),
    loadJson(CRITERIA_PATH),
  ])
  const apiKey = process.env.GEMINI_API_KEY || ""
  const embedder = await createEmbedder()
  const incidentDocs = incidents.map(i => ({ id: i.id, text: incidentToText(i), raw: i }))

  const incidentIndex = await createHybridIndex(incidentDocs, { embedder })
  console.log(`[rag] 검색 모드: ${incidentIndex.mode} | 생성 모드: ${apiKey ? GEMINI_MODEL : "rule"}`)

  if (sentence) {
    await runCliSentence(sentence, { incidentIndex, allCriteria, apiKey })
    return
  }

  // 기준이나 규칙, 질문이 바뀌면 전부 다시 매긴다
  const criteriaHash = hashItem([allCriteria, apiKey ? QUESTIONS : null, await readFile(new URL("./rules.mjs", import.meta.url), "utf8").then((s) => s.replace(/\r/g, ""))])
  const modeKey = apiKey ? GEMINI_MODEL : "rule"
  const oldCache = await loadJson(CACHE_PATH, { entries: {} })
  const nextCache = { version: 1, entries: {} }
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
      Promise.all(batch.map(({ item }) => assess(item, { selfId: item.id, incidentIndex, allCriteria, apiKey }))),
      apiKey && k < batches.length - 1 ? sleep(BATCH_INTERVAL_MS) : null,
    ])
    results.forEach(({ failed, assessment }, n) => {
      if (failed) pending++
      // 호출이 실패한 사건은 해시를 비워 다음 실행에서 다시 묻는다
      nextCache.entries[batch[n].item.id] = { hash: failed ? null : batch[n].hash, assessment }
    })
  }
  const order = Object.fromEntries(jobs.map(({ item }) => [item.id, nextCache.entries[item.id]]))
  nextCache.entries = order
  for (const [id, entry] of Object.entries(order)) items[id] = entry.assessment

  // 내용이 그대로면 시각도 그대로 둔다. 자동 수집이 빈 커밋을 만들지 않게 한다
  const old = await loadJson(ASSESSMENTS_PATH, {})
  let output = buildOutput({ items, allCriteria })
  const same = JSON.stringify([old.items, old.criteria]) === JSON.stringify([output.items, output.criteria])
  if (same) output = { ...output, updatedAt: old.updatedAt }
  await Promise.all([
    writeJsonAtomic(CACHE_PATH, nextCache),
    writeJsonAtomic(ASSESSMENTS_PATH, output),
  ])

  const counts = { major: 0, caution: 0, minor: 0 }
  for (const v of Object.values(items)) counts[v.severity] = (counts[v.severity] ?? 0) + 1
  console.log(
    `[rag] 완료: 총 ${Object.keys(items).length}건 (캐시 ${hits}, 신규 ${fresh}, 뉴스 제외 ${skippedNews}, 재시도 대기 ${pending}) | 인용 기준 ${Object.keys(output.criteria).length}개`,
  )
  console.log(`[rag] 등급별: 중대 ${counts.major}, 주의 ${counts.caution}, 경미 ${counts.minor}`)
}

if (import.meta.main) await main()
