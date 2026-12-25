import { createHash } from "node:crypto"
import { readFile, rename, writeFile } from "node:fs/promises"
import { GEMINI_MODEL, classifyWithGemini } from "./llm.mjs"
import { assessByRule, detectAttack, detectCategory, detectStatus, extractAffected, isNewsAssessable } from "./rules.mjs"
import { createEmbedder, createHybridIndex, criterionToText, incidentToText } from "./search.mjs"

const ROOT = new URL("../../", import.meta.url)
const INCIDENTS_PATH = new URL("public/data/incidents.json", ROOT)
const NEWS_PATH = new URL("public/data/news.json", ROOT)
const ASSESSMENTS_PATH = new URL("public/data/assessments.json", ROOT)
const CRITERIA_PATH = new URL("./criteria.json", import.meta.url)
const CACHE_PATH = new URL("./cache.json", import.meta.url)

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

async function classifyOne({ item, selfId, criteriaIndex, incidentIndex, allCriteria, apiKey }) {
  const queryText = incidentToText(item)
  const [criteriaHits, incidentHits] = await Promise.all([
    criteriaIndex.search(queryText, { topK: 8 }),
    incidentIndex.search(queryText, { topK: 3, excludeId: selfId }),
  ])
  const retrievedCriteria = criteriaHits.map(h => h.item.raw)
  const similarIncidents = incidentHits.map(h => h.item.raw)
  const similarIds = similarIncidents.map(i => i.id)

  if (apiKey) {
    try {
      const res = await classifyWithGemini({
        apiKey,
        item,
        retrievedCriteria,
        similarIncidents,
        selfId,
      })
      if (res.ok) {
        return {
          ...res.value,
          similar: res.value.similar.length ? res.value.similar : similarIds,
          by: GEMINI_MODEL,
        }
      }
      console.warn(`[rag] LLM 응답 폐기(${selfId ?? "query"}): ${res.reason} → 규칙 판정`)
    } catch (err) {
      console.warn(`[rag] LLM 호출 실패(${selfId ?? "query"}): ${err.message} → 규칙 판정`)
    }
  }

  const rule = assessByRule(item, allCriteria)
  return { ...rule, similar: similarIds, by: "rule" }
}

async function runCliSentence(sentence, { criteriaIndex, incidentIndex, allCriteria, apiKey }) {
  const item = {
    org: null,
    category: detectCategory(sentence, null),
    attack: detectAttack(sentence),
    status: detectStatus(sentence),
    affected: extractAffected(sentence),
    title: sentence,
    summary: "",
  }
  const result = await classifyOne({
    item,
    selfId: null,
    criteriaIndex,
    incidentIndex,
    allCriteria,
    apiKey,
  })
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
  const criteriaDocs = allCriteria.map(c => ({ id: c.id, text: criterionToText(c), raw: c }))
  const incidentDocs = incidents.map(i => ({ id: i.id, text: incidentToText(i), raw: i }))

  const [criteriaIndex, incidentIndex] = await Promise.all([
    createHybridIndex(criteriaDocs, { embedder }),
    createHybridIndex(incidentDocs, { embedder }),
  ])
  console.log(`[rag] 검색 모드: ${incidentIndex.mode} | 생성 모드: ${apiKey ? GEMINI_MODEL : "rule"}`)

  if (sentence) {
    await runCliSentence(sentence, { criteriaIndex, incidentIndex, allCriteria, apiKey })
    return
  }

  // 기준이나 규칙 코드가 바뀌면 전부 다시 매긴다
  const criteriaHash = hashItem([allCriteria, await readFile(new URL("./rules.mjs", import.meta.url), "utf8").then((s) => s.replace(/\r/g, ""))])
  const modeKey = apiKey ? GEMINI_MODEL : "rule"
  const oldCache = await loadJson(CACHE_PATH, { entries: {} })
  const nextCache = { version: 1, entries: {} }
  const items = {}
  let hits = 0
  let fresh = 0
  let skippedNews = 0

  for (const inc of incidents) {
    const inputHash = hashItem({ criteriaHash, modeKey, kind: "incident", inc: {
      id: inc.id, org: inc.org, category: inc.category, attack: inc.attack,
      status: inc.status, affected: inc.affected, title: inc.title, summary: inc.summary,
    } })
    const cached = oldCache.entries?.[inc.id]
    if (cached && cached.hash === inputHash && cached.assessment) {
      items[inc.id] = cached.assessment
      nextCache.entries[inc.id] = cached
      hits++
      continue
    }
    const assessment = await classifyOne({
      item: inc,
      selfId: inc.id,
      criteriaIndex,
      incidentIndex,
      allCriteria,
      apiKey,
    })
    items[inc.id] = assessment
    nextCache.entries[inc.id] = { hash: inputHash, assessment }
    fresh++
  }

  for (const n of news.items ?? []) {
    if (!isNewsAssessable(n)) {
      skippedNews++
      continue
    }
    const normalized = {
      id: n.id,
      org: null,
      category: n.category ?? detectCategory(n.title, null),
      attack: detectAttack(n.title),
      status: detectStatus(n.title),
      affected: extractAffected(n.title),
      title: n.title,
      summary: "",
    }
    const inputHash = hashItem({ criteriaHash, modeKey, kind: "news", news: normalized })
    const cached = oldCache.entries?.[n.id]
    if (cached && cached.hash === inputHash && cached.assessment) {
      items[n.id] = cached.assessment
      nextCache.entries[n.id] = cached
      hits++
      continue
    }
    const assessment = await classifyOne({
      item: normalized,
      selfId: n.id,
      criteriaIndex,
      incidentIndex,
      allCriteria,
      apiKey,
    })
    items[n.id] = assessment
    nextCache.entries[n.id] = { hash: inputHash, assessment }
    fresh++
  }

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
    `[rag] 완료: 총 ${Object.keys(items).length}건 (캐시 ${hits}, 신규 ${fresh}, 뉴스 제외 ${skippedNews}) | 인용 기준 ${Object.keys(output.criteria).length}개`,
  )
  console.log(`[rag] 등급별: 중대 ${counts.major}, 주의 ${counts.caution}, 경미 ${counts.minor}`)
}

if (import.meta.main) await main()
