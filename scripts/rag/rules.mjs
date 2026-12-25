import { classify as baseClassifyCategory } from "../lib/rules.mjs"

export const CATEGORIES = ["finance", "government", "telecom", "medical", "education", "commerce", "other"]
export const ATTACKS = ["leak", "ransomware", "ddos", "theft", "intrusion"]
export const SEVERITIES = ["major", "caution", "minor"]
export const STRICT_CATEGORIES = new Set(["finance", "government"])

const NEGATION_RE = /(?:유출|노출|포함|반출|탈취|확인|발생)되지\s*않|않았|않다|없었|없다|아니다|안전하|미포함|미유출/
const ENCRYPT_RE = /암호화(?:된|돼|되어|된\s)|해시(?:된|화)|일방향\s*암호/
const KEY_SAFE_RE = /(?:복호화\s*키|암호를?\s*푸는\s*키).{0,12}(?:유출되지\s*않|안전|없)/
const OUTAGE_RE = /멈췄|중단|마비|먹통|접속\s*불가|서비스\s*장애|시스템\s*폐쇄|다운되|불통/

const SENSITIVE_GROUPS = [
  { key: "rrn", re: /주민등록번호|주민번호|실명확인번호|외국인등록/ },
  { key: "passport", re: /여권번호|여권/ },
  { key: "medical", re: /진료정보|진료기록|진료\s*경험|의료기록|의무기록|병력|처방|상담\s*기록|환자\s*검사|건강정보/ },
  { key: "finance", re: /계좌번호|통장\s*비밀번호|환불계좌|카드번호|신용카드|금융거래\s*정보|금융정보|통장\s*사본|신분증/ },
  { key: "auth", re: /비밀번호(?!를?\s*(?:무작위|대입|추측|시도))|공동인증서|공인인증서|개인키|인증서/ },
]

const MAJOR_STRICT_SENSITIVE = new Set(["rrn", "passport", "medical", "finance", "auth"])
const MAJOR_GENERAL_SENSITIVE = new Set(["rrn", "passport", "medical", "finance"])

const EXTRA_SECTORS = [
  ["finance", /예탁결제원|저축은행|금융실명|신용카드|증권|보험|카드|은행|빗썸|업비트|위믹스|토스|효성에프엠에스|가상자산/],
  ["government", /관세청|외교부|법무부|산업인력공단|부산교통공사|공단|공사|부처|지자체|시청|군청|구청|교육청|경찰청|국세청|국방부|국정원|행안부|과기정통부|법원|정부/],
  ["medical", /병원|의료원|의료기관|제약|의원|약국|굿닥|아이디에스앤트러스트/],
  ["telecom", /kt클라우드|스카이라이프|프리텔레콤|티플러스|kg모바일|알뜰폰|skt|sk텔레콤|lgu\+|유플러스|통신사|\bkt\b/i],
  ["education", /대학교|대학|학교|학원|콴다|마이풀|극동대|연세대|고려대|서울과기대|웅진씽크빅/],
  ["commerce", /쿠팡|롯데온|다나와|예스24|알라딘|글로우픽|캐치테이블|왓챠|홈플러스|11번가|gs25|cu|g마켓|lf몰|농협몰|스마일게이트|soop|커리어넷|교보문고|쇼핑|예매|배달|게임|커뮤니티/],
]

export function detectCategory(text, fallback = null) {
  const fromBase = baseClassifyCategory(text)
  if (fromBase) return fromBase
  const compact = String(text ?? "").normalize("NFKC").toLowerCase().replace(/\s+/g, "")
  for (const [category, re] of EXTRA_SECTORS) {
    if (re.test(compact)) return category
  }
  return fallback ?? "other"
}

export function detectAttack(text) {
  const t = String(text ?? "")
  if (/랜섬웨어|ransomware|건라|에베레스트|락빗/i.test(t)) return "ransomware"
  if (/디도스|ddos/i.test(t)) return "ddos"
  if (/탈취.{0,12}(?:원|가상자산|코인|자산)|부정결제|소액결제|무단\s*사용|브리지\s*해킹|도용/i.test(t)) return "theft"
  if (/유출|노출|빼냈|새어\s*나|빠져나|탈취|명단/.test(t)) return "leak"
  return "intrusion"
}

export function detectStatus(text) {
  const t = String(text ?? "")
  if (/(?:해커|랜섬웨어\s*조직|공격자).{0,20}(?:주장|등록|샘플)|공개\s*주장|해킹\s*주장/.test(t)) return "claimed"
  if (/조사\s*착수|조사\s*중|추정|정황|우려|가능성|파악\s*중|확인\s*중/.test(t)) return "investigating"
  return "confirmed"
}

function parseKoreanNumber(raw) {
  const clean = raw.replace(/[,\s여약~+]/g, "")
  let total = 0
  let matched = false
  for (const [, val, unit] of clean.matchAll(/(\d+(?:\.\d+)?)(억|만|천)?/g)) {
    matched = true
    const num = Number(val)
    if (unit === "억") total += num * 1e8
    else if (unit === "만") total += num * 1e4
    else if (unit === "천") total += num * 1e3
    else total += num
  }
  return matched && total > 0 ? Math.round(total) : null
}

export function extractAffected(text) {
  const t = String(text ?? "").replace(/,/g, "")
  // Monetary loss first
  const won = t.match(/(\d+(?:\.\d+)?\s*(?:억|만)\s*(?:\d+\s*만\s*)?(?:\d+\s*천\s*)?|\d+)\s*여?\s*원/)
  if (won) {
    const count = parseKoreanNumber(won[1])
    if (count && count >= 10000) return { count, unit: "원" }
  }
  // People / records count (skip "1년", "3자리" etc.)
  const people = t.match(/(\d+(?:\.\d+)?\s*만(?:\s*\d+\s*천|\s*\d+)?|\d+\s*천|\d+)\s*여?\s*(명|건|개(?![가-힣]))/)
  if (people) {
    const count = parseKoreanNumber(people[1])
    if (count) return { count, unit: people[2] === "명" ? "명" : "건" }
  }
  return null
}

/**
 * Split Korean text into clauses so negation only suppresses items in the negated clause.
 */
function splitClauses(text) {
  return String(text ?? "")
    .split(/[.!?。！？\n]+|[,;]\s*(?=[가-힣A-Za-z])/)
    .map(s => s.trim())
    .filter(Boolean)
}

export function analyzeText(text) {
  const clauses = splitClauses(text)
  const leakedSensitive = new Set()
  const encryptedSensitive = new Set()
  const negatedSensitive = new Set()
  const hasAnyNegation = clauses.some(c => NEGATION_RE.test(c))
  const keySafe = KEY_SAFE_RE.test(text)
  const serviceOutage = OUTAGE_RE.test(text)

  for (const clause of clauses) {
    const negated = NEGATION_RE.test(clause)
    const encryptedClause = /민감정보.{0,8}암호화|암호화돼\s*있|암호화되어\s*있/.test(clause)
    for (const { key, re } of SENSITIVE_GROUPS) {
      const m = clause.match(re)
      if (!m) continue
      if (negated) {
        negatedSensitive.add(key)
        continue
      }
      // Check if the specific sensitive term is immediately modified by "암호화된"
      const idx = m.index ?? 0
      const prefix = clause.slice(Math.max(0, idx - 14), idx)
      if (ENCRYPT_RE.test(prefix) || encryptedClause) {
        encryptedSensitive.add(key)
      } else {
        leakedSensitive.add(key)
      }
    }
  }

  return {
    leakedSensitive: [...leakedSensitive],
    encryptedSensitive: [...encryptedSensitive],
    negatedSensitive: [...negatedSensitive],
    hasAnyNegation,
    allEncrypted: leakedSensitive.size === 0 && encryptedSensitive.size > 0,
    keySafe,
    serviceOutage,
  }
}

export function isNewsAssessable(item) {
  const title = String(item?.title ?? "")
  const category = item?.category ?? detectCategory(title, null)
  const attack = detectAttack(title)
  const affected = extractAffected(title)
  const info = analyzeText(title)
  const hasSignal =
    affected !== null ||
    info.leakedSensitive.length > 0 ||
    info.encryptedSensitive.length > 0 ||
    info.serviceOutage ||
    attack === "ransomware" ||
    attack === "theft" ||
    (category && ["finance", "government"].includes(category))
  return Boolean(category && hasSignal)
}

function pickReasons(ids, validSet) {
  const unique = []
  for (const id of ids) {
    if (id && validSet.has(id) && !unique.includes(id)) unique.push(id)
    if (unique.length === 3) break
  }
  return unique
}

/**
 * Deterministic rule-based classification grounded on retrieved criteria IDs.
 */
export function assessByRule(item, allCriteria) {
  const text = [item.org, item.title, item.summary].filter(Boolean).join(" ")
  const category = CATEGORIES.includes(item.category) ? item.category : detectCategory(text)
  const attack = ATTACKS.includes(item.attack) ? item.attack : detectAttack(text)
  const status = ["confirmed", "investigating", "claimed"].includes(item.status)
    ? item.status
    : detectStatus(text)
  // 등록된 사건은 규모를 이미 검수했다. 비어 있으면 본문의 1만 이상 숫자만 믿는다
  const found = item.affected ?? extractAffected(text)
  const affected = item.affected || item.affected === undefined || found?.count >= 1e4 ? found : null
  const strict = STRICT_CATEGORIES.has(category)
  const info = analyzeText(text)

  const won = affected?.unit === "원"
  const n = affected?.count ?? null
  const validSet = new Set(allCriteria.map(c => c.id))
  const reasons = []
  let severity

  const hasStrictMajorSensitive = info.leakedSensitive.some(k => MAJOR_STRICT_SENSITIVE.has(k))
  const hasGeneralMajorSensitive = info.leakedSensitive.some(k => MAJOR_GENERAL_SENSITIVE.has(k))
  const hasAnyLeakedSensitive = info.leakedSensitive.length > 0
  const hasAnyEncryptedSensitive = info.encryptedSensitive.length > 0

  const strictSensitive = Object.entries({
    rrn: "strict-rrn", passport: "strict-rrn", medical: "strict-medical", finance: "strict-account-card", auth: "strict-password-cert",
  }).filter(([k]) => info.leakedSensitive.includes(k)).map(([, id]) => id)

  if (strict) {
    if (won && n >= 1e9) {
      severity = "major"
      reasons.push("strict-loss-1b")
    } else if (!won && n !== null && n >= 1e4) {
      severity = "major"
      reasons.push("strict-scale-10k", ...strictSensitive)
    } else if (hasStrictMajorSensitive) {
      severity = "major"
      reasons.push(...strictSensitive)
    } else if (attack === "ransomware" && info.serviceOutage) {
      severity = "major"
      reasons.push("strict-ransom-down")
    } else if (hasAnyEncryptedSensitive && info.leakedSensitive.length === 0) {
      severity = "caution"
      reasons.push("strict-encrypted", "strict-default-caution")
    } else if (n !== null && n < 1e4) {
      severity = "caution"
      reasons.push("strict-small-leak")
    } else {
      severity = "caution"
      reasons.push("strict-default-caution")
    }
  } else {
    if (won && n >= 1e10) {
      severity = "major"
      reasons.push("general-loss-10b")
    } else if (!won && n !== null && n >= 1e6) {
      severity = "major"
      reasons.push("general-scale-1m")
    } else if (attack === "ransomware" && info.serviceOutage) {
      severity = "major"
      reasons.push("general-ransom-down")
    } else if (!won && n !== null && n >= 1e4 && hasGeneralMajorSensitive) {
      severity = "major"
      reasons.push("general-10k-sensitive")
    } else if (!won && n !== null && n >= 1e4) {
      severity = "caution"
      reasons.push("general-scale-10k")
    } else if (hasAnyLeakedSensitive || hasAnyEncryptedSensitive) {
      severity = "caution"
      reasons.push("general-sensitive")
      if (info.allEncrypted) reasons.push("encrypted-info")
    } else if (attack === "ransomware") {
      severity = "caution"
      reasons.push("general-ransomware")
    } else if (attack === "theft") {
      severity = "caution"
      reasons.push("general-theft")
    } else if (attack === "ddos" && n === null) {
      severity = "minor"
      reasons.push("ddos-unknown")
    } else if (!won && n !== null && n < 1e4) {
      severity = "minor"
      reasons.push("general-small-contact")
    } else {
      severity = "minor"
      reasons.push("general-unknown-plain")
    }
  }

  if (info.negatedSensitive.length > 0 && severity !== "major") {
    reasons.push("negated-info")
  }
  if (info.allEncrypted && !reasons.includes("encrypted-info") && !reasons.includes("strict-encrypted")) {
    reasons.push("encrypted-info")
  }

  if (status === "claimed" && severity === "major") {
    severity = "caution"
    reasons.unshift("claimed-cap")
  } else if (status === "claimed") {
    reasons.push("claimed-cap")
  }

  // Final hard invariants
  if (strict && severity === "minor") severity = "caution"
  if (status === "claimed" && severity === "major") severity = "caution"

  return {
    severity,
    category,
    attack,
    reasons: pickReasons(reasons, validSet),
  }
}

/**
 * Validate LLM output against schema, retrieved criteria IDs, and domain invariants.
 */
export function validateAssessment(candidate, { status, retrievedCriteriaIds, validIncidentIds, selfId }) {
  if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) {
    return { ok: false, reason: "응답이 객체가 아님" }
  }
  const { severity, category, attack, reasons, similar } = candidate
  if (!SEVERITIES.includes(severity)) return { ok: false, reason: "severity 값 오류" }
  if (!CATEGORIES.includes(category)) return { ok: false, reason: "category 값 오류" }
  if (!ATTACKS.includes(attack)) return { ok: false, reason: "attack 값 오류" }
  if (!Array.isArray(reasons) || reasons.length < 1 || reasons.length > 3) {
    return { ok: false, reason: "reasons 개수 오류(1~3)" }
  }
  const allowedCriteria = new Set(retrievedCriteriaIds)
  for (const id of reasons) {
    if (typeof id !== "string" || !allowedCriteria.has(id)) {
      return { ok: false, reason: `검색되지 않은 기준 인용: ${id}` }
    }
  }
  const cleanSimilar = []
  if (similar !== undefined) {
    if (!Array.isArray(similar) || similar.length > 3) {
      return { ok: false, reason: "similar 개수 오류(0~3)" }
    }
    const allowedIncidents = new Set(validIncidentIds)
    for (const id of similar) {
      if (typeof id !== "string" || id === selfId || !allowedIncidents.has(id)) {
        return { ok: false, reason: `유효하지 않은 유사 사건 ID: ${id}` }
      }
      if (!cleanSimilar.includes(id)) cleanSimilar.push(id)
    }
  }
  if (STRICT_CATEGORIES.has(category) && severity === "minor") {
    return { ok: false, reason: "금융·정부 분야는 경미 불가" }
  }
  if (status === "claimed" && severity === "major") {
    return { ok: false, reason: "해커 주장(claimed) 사고는 중대 불가" }
  }
  return {
    ok: true,
    value: {
      severity,
      category,
      attack,
      reasons: [...new Set(reasons)],
      similar: cleanSimilar,
    },
  }
}
