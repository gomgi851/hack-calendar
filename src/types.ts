/** 데이터 계약. public/data/*.json 과 scripts/ 가 모두 이 형식을 따른다. */
import type { Severity } from "./lib/severity"
export type CategoryId =
  | "finance" // 금융: 은행, 카드, 보험, 증권, 가상자산 거래소
  | "government" // 정부·공공: 부처, 지자체, 공공기관, 공기업, 군, 법원
  | "telecom" // 통신
  | "medical" // 의료: 병원, 제약, 의료기기
  | "education" // 교육: 학교, 대학, 학원, 교육 서비스
  | "commerce" // 쇼핑·플랫폼: 온라인 쇼핑, 예매, 배달, 커뮤니티, 게임
  | "other" // 기타: 제조, IT, 언론, 물류 등

export type AttackType =
  | "leak" // 정보 유출 (외부 침입, 크리덴셜 스터핑 포함)
  | "ransomware" // 랜섬웨어
  | "ddos" // 디도스
  | "theft" // 자산 탈취 (가상자산, 부정결제)
  | "intrusion" // 그 밖의 침입, 악성코드, 변조

export type Status =
  | "confirmed" // 해당 기관 또는 정부가 인정
  | "investigating" // 조사 중
  | "claimed" // 공격자 주장만 있음

export interface Source {
  title: string
  publisher: string
  url: string
  /** YYYY-MM-DD */
  publishedAt: string
}

/** public/data/incidents.json : Incident[] (date 내림차순) */
export interface Incident {
  /** YYYY-MM-DD-영문슬러그. 변경 금지 (공유 링크에 쓰임) */
  id: string
  /** 달력 칸에 들어가는 짧은 기관명 */
  org: string
  category: CategoryId
  attack: AttackType
  /** 달력에 놓이는 날짜: 처음 공개된 날. YYYY-MM-DD (KST) */
  date: string
  /** 실제 침해가 시작된 날. 모르면 null */
  occurredAt: string | null
  /** 40자 이내의 사실 한 줄 */
  title: string
  /** 2문장 이내, 출처에 있는 사실만 */
  summary: string
  /** 공식 발표된 피해 규모. 모르면 null */
  affected: { count: number; unit: "명" | "건" | "원" } | null
  status: Status
  /** 1개 이상 */
  sources: Source[]
}

/** public/data/assessments.json : npm run classify 가 만든다. 키는 사건 또는 뉴스 id */
export interface Assessment {
  severity: "major" | "caution" | "minor"
  /** criteria 의 키 */
  reasons: string[]
  /** 탐지된 위협 패턴·공격 경로 */
  vector?: string | null
  /** 본문에서 추출한 핵심 판단 사실 */
  facts?: string[]
  /** playbooks 의 키 */
  playbooks?: string[]
  /** advisories 의 키 (관련 2026 최신 대응 공지) */
  advisories?: string[]
  /** 비슷한 사건 id */
  similar: string[]
  /** 비슷한 사건별 유사 근거 */
  similarMeta?: { id: string; why: string }[]
}
export interface PlaybookInfo {
  title: string
  report: string
  steps: string[]
}
export interface RelatedAdvisory {
  title: string
  publisher: string
  url: string
  publishedAt: string
  action: string
  cve: string | null
}
export interface AssessmentFile {
  items: Record<string, Assessment>
  criteria: Record<string, { label: string; text: string }>
  playbooks?: Record<string, PlaybookInfo>
  advisories?: Record<string, RelatedAdvisory>
}

/** 화면에서 쓰는 사건: 분류 결과를 합친 것 */
export interface Case extends Incident {
  severity: Assessment["severity"]
  reasons: { label: string; text: string }[]
  vector: string | null
  facts: string[]
  playbooks: (PlaybookInfo & { id: string })[]
  advisories: (RelatedAdvisory & { id: string })[]
  similar: Case[]
  similarWhy: Record<string, string>
}

/** public/data/news.json : { updatedAt: ISO 문자열, items: NewsItem[] } 자동 수집된 기사 제목 */
export interface NewsItem {
  id: string
  title: string
  publisher: string
  url: string
  /** ISO 8601 (+09:00) */
  publishedAt: string
  category: CategoryId | null
  /** assessments.json에서 합친다 */
  severity?: Severity
  /** 이 기사가 다루는 등록된 사고 */
  incident?: Case
}

export interface NewsFile {
  updatedAt: string
  items: NewsItem[]
}

/** 동향 화면 네 곳이 함께 쓰는 주제 */
export type Topic = "ai" | "vuln" | "malware" | "web" | "cloud" | "crypto" | "network" | "privacy" | "other"

/** public/data/trends/projects.json : TrendFile<Project>, starsWeek 내림차순 */
export interface Project {
  /** owner/repo */
  id: string
  url: string
  /** 한국어 한 줄, 60자 이내. 무엇을 하는 도구인지 */
  summary: string
  topic: Topic
  stars: number
  /** 최근 7일 동안 는 별. 기록이 7일이 안 되면 null */
  starsWeek: number | null
  language: string | null
  license: string | null
  /** YYYY-MM-DD */
  createdAt: string
  pushedAt: string
}

/** public/data/trends/papers.json : TrendFile<Paper>, publishedAt 내림차순 */
export interface Paper {
  /** arXiv 번호나 DOI */
  id: string
  url: string
  title: string
  /** 한국어 한 줄, 80자 이내. 무엇을 밝혔는지 */
  summary: string
  topic: Topic
  authors: string[]
  /** 학회·학술지. 예: "USENIX Security 2026". 확인되지 않으면 null */
  venue: string | null
  citations: number | null
  /** 주목받는 까닭. 점수를 만든 근거만 */
  signals: ("recent" | "top-venue" | "award" | "cited" | "discussed")[]
  publishedAt: string
}

/** public/data/trends/advisories.json : 최신 보안공지·대응 가이드·CISA KEV */
export interface Advisory {
  id: string
  url: string
  title: string
  publisher: string
  region: "kr" | "global"
  kind: "notice" | "guide" | "vuln" | "kev"
  topic: Topic
  cve: string | null
  vendor: string | null
  product: string | null
  action: string
  dueDate: string | null
  ransomware: boolean
  publishedAt: string
}

/** 실시간 국내 보안 채용 공고 (점핏·링커리어·랠릿) */
export interface JobPosting {
  id: string
  title: string
  company: string
  url: string
  source: string
  career: string
  experience: "newcomer" | "experienced" | "any"
  location: string | null
  deadline: string | null
  skills: string[]
  topic: Topic
}

/** public/data/trends/opinions.json : TrendFile<Opinion>, publishedAt 내림차순 */
export interface Opinion {
  id: string
  url: string
  title: string
  /** 외국어 제목의 우리말 번역. 한국어 글이면 null */
  titleKo: string | null
  author: string | null
  publisher: string
  region: "kr" | "global"
  topic: Topic
  publishedAt: string
}

/** public/data/trends/jobs.json */
export interface JobsFile {
  updatedAt: string
  /** 공식 통계나 공개 집계. 원문에서 확인한 값만 */
  series: {
    id: string
    label: string
    unit: string
    region: "kr" | "global"
    source: { publisher: string; title: string; url: string }
    /** period 는 "2025" 나 "2026-03" */
    points: { period: string; value: number }[]
  }[]
  /** KOSIS 직종 134(네트워크·정보보안 전문가) 공식 반기 수급 요약 */
  occupation?: {
    period: string
    label: string
    openings: number
    hired: number
    unfilled: number
    planned: number
    sourceUrl: string
  }
  /** 실시간 국내 보안 채용 공고 */
  postings?: JobPosting[]
  /** 채용·인력 변화를 다룬 기사와 보고서 */
  items: Opinion[]
}

export interface TrendFile<T> {
  updatedAt: string
  items: T[]
}
