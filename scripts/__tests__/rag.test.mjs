import { readFile } from "node:fs/promises"
import { describe, expect, it, vi } from "vitest"
import { buildOutput } from "../rag/classify.mjs"
import { classifyWithGemini } from "../rag/llm.mjs"
import { analyzeText, assessByRule, extractAffected, validateAssessment } from "../rag/rules.mjs"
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

  it("잘못된 LLM 응답(미검색 기준, 금융 경미, claimed 중대, 스키마 오류)을 폐기한다", async () => {
    const base = {
      status: "confirmed",
      retrievedCriteriaIds: ["strict-scale-10k", "strict-default-caution"],
      validIncidentIds: ["2026-12-25-customs"],
      selfId: "2026-12-25-self",
    }

    expect(
      validateAssessment(
        { severity: "major", category: "finance", attack: "leak", reasons: ["hallucinated-id"], similar: [] },
        base,
      ).ok,
    ).toBe(false)

    expect(
      validateAssessment(
        { severity: "minor", category: "finance", attack: "leak", reasons: ["strict-default-caution"], similar: [] },
        base,
      ).ok,
    ).toBe(false)

    expect(
      validateAssessment(
        { severity: "major", category: "commerce", attack: "leak", reasons: ["strict-scale-10k"], similar: [] },
        { ...base, status: "claimed" },
      ).ok,
    ).toBe(false)

    const fakeFetch = vi.fn(async () =>
      Response.json({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    severity: "minor",
                    category: "government",
                    attack: "leak",
                    reasons: ["strict-default-caution"],
                    similar: [],
                  }),
                },
              ],
            },
          },
        ],
      }),
    )
    const llmRes = await classifyWithGemini({
      apiKey: "dummy-key",
      item: { org: "기관", category: "government", attack: "leak", status: "confirmed", title: "테스트", summary: "" },
      retrievedCriteria: criteria.filter(c => c.id === "strict-default-caution"),
      similarIncidents: [{ id: "2026-12-25-customs", org: "관세청", category: "government", attack: "leak", status: "investigating", title: "유출", summary: "" }],
      fetchImpl: fakeFetch,
    })
    expect(llmRes.ok).toBe(false)
    expect(llmRes.reason).toContain("경미 불가")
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
})
