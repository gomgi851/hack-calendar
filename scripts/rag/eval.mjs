import { readFile } from "node:fs/promises"
import { assessByRule } from "./rules.mjs"

const ROOT = new URL("../../", import.meta.url)
const [incidents, allCriteria, evalCases, savedAssessments] = await Promise.all([
  readFile(new URL("public/data/incidents.json", ROOT), "utf8").then(JSON.parse),
  readFile(new URL("./criteria.json", import.meta.url), "utf8").then(JSON.parse),
  readFile(new URL("./eval.json", import.meta.url), "utf8").then(JSON.parse),
  readFile(new URL("public/data/assessments.json", ROOT), "utf8").then(JSON.parse).catch(() => ({ items: {} })),
])

const byId = new Map(incidents.map(i => [i.id, i]))
const savedItems = savedAssessments?.items ?? {}

let ruleCorrect = 0
let savedCorrect = 0
const ruleWrong = []
const savedWrong = []

for (const testCase of evalCases) {
  const inc = byId.get(testCase.id)
  if (!inc) {
    ruleWrong.push({ id: testCase.id, expected: testCase.expected, actual: "NOT_FOUND", note: testCase.note })
    savedWrong.push({ id: testCase.id, expected: testCase.expected, actual: "NOT_FOUND", note: testCase.note })
    continue
  }

  const rulePred = assessByRule(inc, allCriteria)
  if (rulePred.severity === testCase.expected) {
    ruleCorrect++
  } else {
    ruleWrong.push({
      id: testCase.id,
      expected: testCase.expected,
      actual: rulePred.severity,
      reasons: rulePred.reasons,
      note: testCase.note,
    })
  }

  const savedPred = savedItems[testCase.id]
  if (!savedPred) {
    savedWrong.push({ id: testCase.id, expected: testCase.expected, actual: "MISSING", note: testCase.note })
  } else if (savedPred.severity === testCase.expected) {
    savedCorrect++
  } else {
    savedWrong.push({
      id: testCase.id,
      expected: testCase.expected,
      actual: savedPred.severity,
      reasons: savedPred.reasons,
      by: savedPred.by,
      note: testCase.note,
    })
  }
}

const total = evalCases.length
const rulePct = ((ruleCorrect / Math.max(1, total)) * 100).toFixed(1)
const savedPct = ((savedCorrect / Math.max(1, total)) * 100).toFixed(1)

console.log(`규칙 판정 평가 결과: ${ruleCorrect}/${total} (${rulePct}%)`)
if (ruleWrong.length) {
  console.log("규칙 판정 틀린 항목:")
  for (const w of ruleWrong) {
    console.log(`  - ${w.id}: 기대=${w.expected}, 실제=${w.actual} [${(w.reasons ?? []).join(", ")}] (${w.note})`)
  }
}

console.log(`최종 판정(assessments.json) 평가 결과: ${savedCorrect}/${total} (${savedPct}%)`)
if (savedWrong.length) {
  console.log("최종 판정 틀린 항목:")
  for (const w of savedWrong) {
    const byTag = w.by ? ` by=${w.by}` : ""
    console.log(`  - ${w.id}: 기대=${w.expected}, 실제=${w.actual}${byTag} [${(w.reasons ?? []).join(", ")}] (${w.note})`)
  }
}

if (ruleWrong.length || savedWrong.length) {
  process.exitCode = 1
}
