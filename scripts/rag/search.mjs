import { createHash } from "node:crypto"
import { readFile, writeFile } from "node:fs/promises"

const DEFAULT_MODEL = "Xenova/multilingual-e5-small"
const VECTORS_PATH = new URL("./vectors.json", import.meta.url)

export function bigrams(text) {
  const clean = String(text ?? "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "")
  if (!clean) return []
  if (clean.length === 1) return [clean]
  const out = []
  for (let i = 0; i < clean.length - 1; i++) out.push(clean.slice(i, i + 2))
  return out
}

export function buildBm25(docs) {
  const k1 = 1.5
  const b = 0.75
  const N = docs.length
  const df = new Map()
  const tokenized = docs.map(doc => {
    const tokens = bigrams(doc.text)
    const tf = new Map()
    for (const tok of tokens) tf.set(tok, (tf.get(tok) ?? 0) + 1)
    for (const tok of tf.keys()) df.set(tok, (df.get(tok) ?? 0) + 1)
    return { id: doc.id, len: tokens.length, tf, raw: doc }
  })
  const avgLen = tokenized.reduce((s, d) => s + d.len, 0) / Math.max(1, N)

  return function search(query, { topK = 5, excludeId = null } = {}) {
    const qTokens = [...new Set(bigrams(query))]
    const scored = []
    for (const d of tokenized) {
      if (excludeId && d.id === excludeId) continue
      let score = 0
      for (const tok of qTokens) {
        const f = d.tf.get(tok)
        if (!f) continue
        const nq = df.get(tok) ?? 0
        const idf = Math.log(1 + (N - nq + 0.5) / (nq + 0.5))
        score += idf * ((f * (k1 + 1)) / (f + k1 * (1 - b + b * (d.len / Math.max(1, avgLen)))))
      }
      if (score > 0) scored.push({ id: d.id, score, item: d.raw })
    }
    scored.sort((a, b) => b.score - a.score)
    return scored.slice(0, topK)
  }
}

function cosine(a, b) {
  let dot = 0
  let na = 0
  let nb = 0
  const len = Math.min(a.length, b.length)
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i]
    na += a[i] * a[i]
    nb += b[i] * b[i]
  }
  return na && nb ? dot / (Math.sqrt(na) * Math.sqrt(nb)) : 0
}

function sha256(text) {
  return createHash("sha256").update(text).digest("hex").slice(0, 16)
}

async function loadVectorCache(model) {
  try {
    const raw = JSON.parse(await readFile(VECTORS_PATH, "utf8"))
    if (raw?.model === model && raw.vectors && typeof raw.vectors === "object") return raw.vectors
  } catch {}
  return {}
}

async function saveVectorCache(model, vectors) {
  await writeFile(VECTORS_PATH, JSON.stringify({ model, vectors }) + "\n")
}

export async function createEmbedder({ model = DEFAULT_MODEL, disable = false } = {}) {
  if (disable || process.env.RAG_NO_EMBED === "1") return null
  try {
    const { pipeline } = await import("@huggingface/transformers")
    const extractor = await pipeline("feature-extraction", model, { dtype: "q8" })
    return {
      model,
      async embed(texts) {
        if (!texts.length) return []
        const out = await extractor(texts, { pooling: "mean", normalize: true })
        const dims = out.dims.at(-1)
        const data = out.data
        const vectors = []
        for (let i = 0; i < texts.length; i++) {
          vectors.push(Array.from(data.slice(i * dims, (i + 1) * dims), v => Number(v.toFixed(5))))
        }
        return vectors
      },
    }
  } catch (err) {
    console.warn(`[rag] 임베딩 모델을 불러오지 못해 BM25만 사용합니다: ${err.message}`)
    return null
  }
}

export function rrfMerge(lists, { topK = 5, k = 60, excludeId = null } = {}) {
  const scores = new Map()
  const items = new Map()
  for (const list of lists) {
    list.forEach((entry, rank) => {
      if (excludeId && entry.id === excludeId) return
      scores.set(entry.id, (scores.get(entry.id) ?? 0) + 1 / (k + rank + 1))
      items.set(entry.id, entry.item)
    })
  }
  return [...scores.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, topK)
    .map(([id, score]) => ({ id, score, item: items.get(id) }))
}

export function incidentToText(inc) {
  const aff = inc.affected ? `${inc.affected.count}${inc.affected.unit}` : "규모 미공개"
  return [inc.org, inc.category, inc.attack, inc.status, aff, inc.title, inc.summary]
    .filter(Boolean)
    .join(" ")
}

export function criterionToText(c) {
  return `${c.label} ${c.scope} ${c.level} ${c.text}`
}

/**
 * Create a hybrid (BM25 + optional multilingual-e5-small embedding) retriever.
 */
export async function createHybridIndex(docs, { embedder = null, cacheVectors = true } = {}) {
  const bm25 = buildBm25(docs)
  let vectors = null

  if (embedder) {
    const cache = cacheVectors ? await loadVectorCache(embedder.model) : {}
    const missing = []
    const keys = docs.map(d => {
      const key = sha256(d.text)
      if (!cache[key]) missing.push({ key, text: `passage: ${d.text}` })
      return key
    })
    if (missing.length) {
      const batchSize = 32
      for (let i = 0; i < missing.length; i += batchSize) {
        const chunk = missing.slice(i, i + batchSize)
        const embedded = await embedder.embed(chunk.map(x => x.text))
        chunk.forEach((x, idx) => {
          cache[x.key] = embedded[idx]
        })
      }
      if (cacheVectors) await saveVectorCache(embedder.model, cache)
    }
    vectors = docs.map((d, i) => ({ id: d.id, vec: cache[keys[i]], item: d }))
  }

  return {
    mode: vectors ? "hybrid" : "bm25",
    async search(query, { topK = 5, excludeId = null } = {}) {
      const bm25Hits = bm25(query, { topK: Math.max(topK * 3, 15), excludeId })
      if (!vectors || !embedder) return bm25Hits.slice(0, topK)
      const [qVec] = await embedder.embed([`query: ${query}`])
      const vecHits = vectors
        .filter(v => !excludeId || v.id !== excludeId)
        .map(v => ({ id: v.id, score: cosine(qVec, v.vec), item: v.item }))
        .sort((a, b) => b.score - a.score)
        .slice(0, Math.max(topK * 3, 15))
      return rrfMerge([bm25Hits, vecHits], { topK, excludeId })
    },
  }
}
