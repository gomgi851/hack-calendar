import type { Advisory } from "@/types"

/** 취약점 영문 이름을 우리말 유형으로. 앞에 있는 것부터 맞춘다 */
const TYPES: [RegExp, string][] = [
  [/remote code execution/i, "원격 코드 실행"],
  [/command inject/i, "명령어 삽입"],
  [/sql/i, "SQL 삽입"],
  [/code injection|eval|dynamically evaluated/i, "코드 삽입"],
  [/xml injection|xxe/i, "XML 삽입"],
  [/cross-site scripting/i, "크로스사이트 스크립팅"],
  [/request forgery/i, "요청 위조"],
  [/path traversal|path equivalence/i, "경로 조작"],
  [/deserializ/i, "역직렬화"],
  [/unrestricted upload/i, "악성 파일 업로드"],
  [/hard-?coded/i, "고정된 비밀번호"],
  [/authentication/i, "인증 우회"],
  [/authorization|access control|privilege/i, "권한 우회"],
  [/out-of-bounds|overflow|use-after-free|memory corruption|type confusion/i, "메모리 손상"],
  [/race condition/i, "경쟁 상태"],
  [/open redirect/i, "주소 바꿔치기"],
  [/cryptographic|random number/i, "암호 검증 허점"],
  [/disclosure|discrepancy/i, "정보 노출"],
  [/input validation|validation of|disallowed inputs|encoding or escaping/i, "입력값 검증 허점"],
]

export const vulnType = (a: Advisory) =>
  TYPES.find(([re]) => re.test(a.title))?.[1] ?? a.title.replace(/^.* — /, "").replace(`${a.vendor} `, "").replace(`${a.product} `, "").replace(/ Vulnerability$/, "")

/** 제품 이름에 회사 이름이 이미 들어 있으면 한 번만 쓴다 */
export const productName = (a: Advisory) =>
  !a.vendor || a.product?.toLowerCase().startsWith(a.vendor.toLowerCase()) ? a.product! : `${a.vendor} ${a.product}`
