/** Gemini 분류 전용 모델(Decisions API)에 본문의 사실만 예/아니오로 묻는다. 등급은 rules.mjs 가 기준표로 정한다 */
export const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-decision-2"

const ask = (instructions) => ({ type: "noul", instructions })
const leaked = (what) => ask(`Does the text say that ${what} were leaked, exposed or stolen, or may have been, in this incident? If the text says they were not included, answer no.`)

/** 키는 rules.mjs 의 민감정보 종류와 같다 */
export const QUESTIONS = {
  rrn: leaked("resident registration numbers or foreigner registration numbers"),
  passport: leaked("passport numbers (even partial) or passport copies"),
  medical: leaked("medical, prescription, health or counseling records"),
  finance: leaked("bank account numbers, card numbers, bankbook copies or ID card copies"),
  auth: leaked("passwords, certificates or private keys"),
  financeEncrypted: ask("Does the text say that the leaked card numbers or bank account numbers were encrypted or hashed?"),
  authEncrypted: ask("Does the text say that the leaked passwords, certificates or keys were encrypted or hashed?"),
  outage: ask("Does the text say that a service or system of the organization stopped working, was shut down or blocked, or became inaccessible because of the attack?"),
}
const KINDS = ["rrn", "passport", "medical", "finance", "auth"]
const RETRYABLE = new Set([429, 500, 503])
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

export async function readFacts(item, { apiKey, model = GEMINI_MODEL, fetchImpl = fetch, sleepImpl = wait, maxRetries = 4, baseDelayMs = 2000 }) {
  const init = {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
    body: JSON.stringify({ model, input: [item.org, item.title, item.summary].filter(Boolean).join("\n"), questions: QUESTIONS }),
  }
  let res
  for (let attempt = 0; ; attempt++) {
    res = await fetchImpl("https://generativelanguage.googleapis.com/v1beta/decisions", { ...init, signal: AbortSignal.timeout(30000) })
    if (!RETRYABLE.has(res.status) || attempt === maxRetries) break
    await sleepImpl(baseDelayMs * 2 ** attempt)
  }
  if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`)
  const answers = (await res.json())?.answers
  const yes = (id) => {
    const p = answers?.[id]?.noul
    if (typeof p !== "number" || !(p >= 0 && p <= 1)) throw new Error(`Gemini 응답 오류: ${id}`)
    return p >= 0.5
  }
  const on = Object.fromEntries(Object.keys(QUESTIONS).map((id) => [id, yes(id)]))
  const encrypted = (k) => (k === "finance" && on.financeEncrypted) || (k === "auth" && on.authEncrypted)
  const found = KINDS.filter((k) => on[k])
  return { leakedSensitive: found.filter((k) => !encrypted(k)), encryptedSensitive: found.filter(encrypted), serviceOutage: on.outage }
}
