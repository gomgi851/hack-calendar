import { plain } from "../lib/news.mjs"
import { accept, article, collect, korea, nist } from "./opinions.mjs"

const kr = {
  publisher: "과학기술정보통신부·KISIA",
  title: "2025년 정보보호산업 실태조사 결과",
  url: "https://eiec.kdi.re.kr/policy/materialView.do?num=291919",
}
const uk = {
  publisher: "영국 과학혁신기술부(DSIT)",
  title: "Cyber security skills in the UK labour market 2026",
  url: "https://www.gov.uk/government/publications/cyber-security-skills-in-the-uk-labour-market-2026/cyber-security-skills-in-the-uk-labour-market-2026",
}

// 연례 보고서에서 동일 기준으로 나란히 제시한 2023~2025년 값. 표 위치는 docs/trends.md 참조.
function annual(id, label, unit, source, values) {
  return { id, label, unit, region: source === kr ? "kr" : "global", source,
    points: values.map((value, i) => ({ period: String(2023 + i), value })) }
}
export const series = [
  annual("kr-information", "국내 정보보안 종사자", "명", kr, [23947, 23987, 27288]),
  annual("kr-physical", "국내 물리보안 종사자", "명", kr, [36361, 42380, 42097]),
  annual("uk-core", "영국 보안 전담 직무 공고", "건", uk, [48492, 32671, 34932]),
  annual("uk-automation", "영국 보안 공고 중 자동화 기술 요구", "%", uk, [9, 11, 15]),
  annual("uk-pay", "영국 보안 공고 중 급여 미표시", "%", uk, [70, 75, 76]),
  annual("uk-agency", "영국 보안 공고 중 채용 대행사 비율", "%", uk, [42, 33, 26]),
]

export function reports(data) {
  if (!Array.isArray(data.results) || !data.results.length) throw Error("GOV.UK 응답 오류")
  return data.results.flatMap(row => {
    const title = plain(row.title ?? "")
    if (!/^\/government\/publications\/[\w-]+$/.test(row.link) || !/cyber/i.test(title) ||
      !accept(title, "research", true)) return []
    const item = article(title, "https://www.gov.uk" + row.link, "GOV.UK", "global", Date.parse(row.public_timestamp))
    return item ? [item] : []
  })
}

const sources = [...korea, nist,
  ["보안뉴스", "https://www.boannews.com/rss/S1N3.xml"],
  ["보안뉴스", "https://www.boannews.com/rss/S1N4.xml"],
  ["GOV.UK", "https://www.gov.uk/api/search.json?q=cyber%20security%20skills&count=100&fields=title,link,public_timestamp&filter_format=research", reports],
]

if (import.meta.main) await collect("jobs", sources, series)
