import { readFile } from "node:fs/promises"
import { describe, expect, it, vi } from "vitest"
import { buildOutput } from "../rag/classify.mjs"
import { QUESTIONS, readFacts } from "../rag/facts.mjs"
import { analyzeText, assessByRule, extractAffected } from "../rag/rules.mjs"
import { buildBm25, createHybridIndex, incidentToText } from "../rag/search.mjs"

const criteria = JSON.parse(await readFile(new URL("../rag/criteria.json", import.meta.url), "utf8"))

describe("RAG 규칙 및 안전장치", () => {
  it("부정문으로 언급된 민감정보는 유출로 치지 않는다", () => {
    const info = analyzeText("이름과 이메일이 유출됐다. 진료정보와 금융거래 정보는 포함되지 않았다.")
    expect(info.leakedSensitive).toEqual([])
    expect(info.negatedSensitive).toContain("medical")
    expect(info.negatedSensitive).toContain("finance")

    const res = assessByRule(
      {
        org: "테스트몰",
        category: "commerce",
        attack: "leak",
        status: "confirmed",
        affected: { count: 500, unit: "명" },
        title: "회원 500명 연락처 유출",
        summary: "이메일과 전화번호가 유출됐다. 주민등록번호와 카드번호는 유출되지 않았다.",
      },
      criteria,
    )
    expect(res.severity).toBe("minor")
    expect(res.reasons).toContain("negated-info")
  })

  it("암호화된 민감정보만 유출된 경우 이를 고려한다", () => {
    const info = analyzeText("아이디와 암호화된 비밀번호가 유출됐다. 복호화 키는 유출되지 않았다.")
    expect(info.allEncrypted).toBe(true)
    expect(info.keySafe).toBe(true)

    const res = assessByRule(
      {
        org: "외교부",
        category: "government",
        attack: "leak",
        status: "confirmed",
        affected: { count: 210, unit: "명" },
        title: "직원 210명 정보 유출",
        summary: "이름과 암호화된 비밀번호가 유출됐다.",
      },
      criteria,
    )
    expect(res.severity).toBe("caution")
    expect(res.reasons).toContain("strict-encrypted")
  })

  it("금융·정부 분야는 경미(minor)를 주지 않는다", () => {
    for (const category of ["finance", "government"]) {
      const res = assessByRule(
        {
          org: "테스트기관",
          category,
          attack: "ddos",
          status: "confirmed",
          affected: null,
          title: "일시적 디도스 공격",
          summary: "피해 규모는 확인되지 않았다.",
        },
        criteria,
      )
      expect(res.severity).not.toBe("minor")
    }
  })

  it("해커 주장만 있는 사고(claimed)는 중대(major)로 올리지 않는다", () => {
    const res = assessByRule(
      {
        org: "테스트은행",
        category: "finance",
        attack: "leak",
        status: "claimed",
        affected: { count: 5000000, unit: "명" },
        title: "고객 500만 명 유출 주장",
        summary: "다크웹에 주민등록번호와 계좌번호를 공개하겠다는 글이 올라왔다.",
      },
      criteria,
    )
    expect(res.severity).toBe("caution")
    expect(res.reasons).toContain("claimed-cap")
  })

  it("검색 결과에서 자기 자신(excludeId)을 제외한다", async () => {
    const docs = [
      { id: "a", text: incidentToText({ org: "관세청", category: "government", attack: "leak", status: "investigating", affected: { count: 860000, unit: "명" }, title: "세관신고 웹 86만 명 유출", summary: "여권번호 일부 유출" }) },
      { id: "b", text: incidentToText({ org: "법무부", category: "government", attack: "leak", status: "confirmed", affected: { count: 12000, unit: "명" }, title: "전자여행허가 1만2000명 유출", summary: "외국인 정보 유출" }) },
    ]
    const bm25 = buildBm25(docs)
    expect(bm25(docs[0].text, { topK: 3, excludeId: "a" }).map(h => h.id)).not.toContain("a")

    const index = await createHybridIndex(docs, { embedder: null })
    expect(index.mode).toBe("bm25")
    expect((await index.search(docs[0].text, { topK: 3, excludeId: "a" })).map(h => h.id)).not.toContain("a")
  })

  it("출력 criteria 에는 실제로 인용된 기준만 포함한다", () => {
    const out = buildOutput({
      items: {
        x: { severity: "caution", category: "finance", attack: "leak", reasons: ["strict-default-caution"], similar: [], by: "rule" },
      },
      allCriteria: criteria,
    })
    expect(Object.keys(out.criteria)).toEqual(["strict-default-caution"])
    expect(out.criteria["strict-default-caution"]).toHaveProperty("label")
    expect(out.criteria["strict-default-caution"]).toHaveProperty("text")
  })

  it("뉴스 제목에서 피해 규모를 추출한다", () => {
    expect(extractAffected("관세청 여행자 세관신고 웹 약 86만명 개인정보 유출")).toEqual({ count: 860000, unit: "명" })
    expect(extractAffected("AI 학습 콴다 11만5000여명 개인정보 추가 유출")).toEqual({ count: 115000, unit: "명" })
    expect(extractAffected("은행연합회 해킹 대출모집인 5만9천여 명 유출")).toEqual({ count: 59000, unit: "명" })
    expect(extractAffected("왓챠 694명 개인정보 유출")).toEqual({ count: 694, unit: "명" })
  })

  it("규모 미공개 디도스는 경미로, 랜섬웨어 시스템 차단은 중대로 분류한다", () => {
    const ddos = assessByRule(
      {
        org: "테스트몰",
        category: "commerce",
        attack: "ddos",
        status: "confirmed",
        affected: null,
        title: "쇼핑몰 디도스 공격",
        summary: "일시적 접속 지연이 발생했으나 피해 규모는 미공개다.",
      },
      criteria,
    )
    expect(ddos.severity).toBe("minor")
    expect(ddos.reasons).toContain("ddos-unknown")

    const ransomBlock = assessByRule(
      {
        org: "테스트기업",
        category: "other",
        attack: "ransomware",
        status: "confirmed",
        affected: null,
        title: "사이버 공격으로 시스템 차단",
        summary: "랜섬웨어 공격을 받아 시스템을 긴급 차단하고 복구 중이다.",
      },
      criteria,
    )
    expect(ransomBlock.severity).toBe("major")
    expect(ransomBlock.reasons).toContain("general-ransom-down")
    expect(ransomBlock.vector?.id).toBe("ransomware-outage")
    expect(ransomBlock.facts).toContain("서비스·업무 중단 또는 긴급 차단 확인")
  })

  it("공격 벡터와 구체적 판단 사실을 추출한다", () => {
    const res = assessByRule(
      {
        org: "테스트커머스",
        category: "commerce",
        attack: "leak",
        status: "confirmed",
        affected: { count: 150000, unit: "명" },
        title: "크리덴셜 스터핑으로 회원 15만 명 개인정보 유출",
        summary: "비밀번호와 이메일이 유출됐다.",
      },
      criteria,
    )
    expect(res.vector).toMatchObject({ id: "credential-stuffing", playbook: "credential-stuffing" })
    expect(res.facts.some(f => f.includes("15만 명"))).toBe(true)
    expect(res.facts.some(f => f.includes("비밀번호"))).toBe(true)
  })
})

describe("모델이 읽은 사실", () => {
  const item = { org: "테스트", category: "other", attack: "leak", status: "confirmed", affected: null, title: "정보 유출", summary: "" }
  const reply = (yes) => Response.json({ answers: Object.fromEntries(Object.keys(QUESTIONS).map((id) => [id, { type: "noul", noul: yes.includes(id) ? 0.97 : 0.02 }])) })
  const opts = (fetchImpl, more) => ({ apiKey: "dummy-key", fetchImpl, sleepImpl: async () => {}, ...more })

  it("암호화된 정보와 그대로 유출된 정보를 나눈다", async () => {
    const facts = await readFacts(item, opts(async () => reply(["rrn", "auth", "authEncrypted", "outage"])))
    expect(facts).toEqual({ leakedSensitive: ["rrn"], encryptedSensitive: ["auth"], serviceOutage: true })
  })

  it("모델이 읽은 사실이 정규식보다 앞선다", () => {
    const text = { ...item, summary: "주민등록번호가 유출됐다." }
    expect(assessByRule(text, criteria).severity).toBe("caution")
    expect(assessByRule(text, criteria, { leakedSensitive: [], encryptedSensitive: [], serviceOutage: false }).severity).toBe("minor")
  })

  it("규모 기준은 모델과 상관없이 숫자로 정한다", () => {
    const none = { leakedSensitive: [], encryptedSensitive: [], serviceOutage: false }
    expect(assessByRule({ ...item, category: "finance", affected: { count: 840000, unit: "건" } }, criteria, none).reasons).toContain("strict-scale-10k")
  })

  it("429/503은 간격을 늘려 다시 묻고, 끝내 실패하거나 답이 빠지면 오류를 낸다", async () => {
    const delays = []
    const replies = [new Response("", { status: 503 }), new Response("", { status: 429 }), reply([])]
    await readFacts(item, opts(async () => replies.shift(), { baseDelayMs: 1000, sleepImpl: async (ms) => { delays.push(ms) } }))
    expect(delays).toEqual([1000, 2000])
    await expect(readFacts(item, opts(async () => new Response("", { status: 503 })))).rejects.toThrow("HTTP 503")
    await expect(readFacts(item, opts(async () => Response.json({ answers: {} })))).rejects.toThrow("응답 오류")
  })
})
