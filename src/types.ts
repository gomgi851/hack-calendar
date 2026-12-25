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
  /** 비슷한 사건 id */
  similar: string[]
}
export interface AssessmentFile {
  items: Record<string, Assessment>
  criteria: Record<string, { label: string; text: string }>
}

/** 화면에서 쓰는 사건: 분류 결과를 합친 것 */
export interface Case extends Incident {
  severity: Assessment["severity"]
  reasons: { label: string; text: string }[]
  similar: Case[]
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
