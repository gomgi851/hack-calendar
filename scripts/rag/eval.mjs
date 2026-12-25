import { readFile } from "node:fs/promises"
import { assessByRule } from "./rules.mjs"

const ROOT = new URL("../../", import.meta.url)
const [incidents, allCriteria, evalCases] = await Promise.all([
  readFile(new URL("public/data/incidents.json", ROOT), "utf8").then(JSON.parse),
  readFile(new URL("./criteria.json", import.meta.url), "utf8").then(JSON.parse),
  readFile(new URL("./eval.json", import.meta.url), "utf8").then(JSON.parse),
])

const byId = new Map(incidents.map(i => [i.id, i]))
let correct = 0
const wrong = []

for (const testCase of evalCases) {
  const inc = byId.get(testCase.id)
  if (!inc) {
    wrong.push({ id: testCase.id, expected: testCase.expected, actual: "NOT_FOUND", note: testCase.note })
    continue
  }
  const pred = assessByRule(inc, allCriteria)
  if (pred.severity === testCase.expected) {
    correct++
  } else {
    wrong.push({
      id: testCase.id,
      expected: testCase.expected,
      actual: pred.severity,
      reasons: pred.reasons,
      note: testCase.note,
    })
  }
}

const total = evalCases.length
const pct = ((correct / Math.max(1, total)) * 100).toFixed(1)
console.log(`평가 결과: ${correct}/${total} (${pct}%)`)
if (wrong.length) {
  console.log("틀린 항목:")
  for (const w of wrong) {
    console.log(`  - ${w.id}: 기대=${w.expected}, 실제=${w.actual} [${(w.reasons ?? []).join(", ")}] (${w.note})`)
  }
  process.exitCode = 1
}
