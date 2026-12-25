# 심각도 분류 RAG

사고(`public/data/incidents.json`)와 판단 가능한 뉴스(`public/data/news.json`)의 심각도(`major` / `caution` / `minor`), 분야, 공격 유형을 근거 기준·유사 사건과 함께 분류합니다.

## 흐름

1. **지식 베이스** (`scripts/rag/criteria.json`): 금융·정부(엄격), 일반, 공통 보정 규칙 24개.
2. **하이브리드 검색** (`scripts/rag/search.mjs`): 한국어 2-gram BM25 + 로컬 다국어 임베딩(`@huggingface/transformers`, `Xenova/multilingual-e5-small`)을 RRF로 결합. 벡터는 `scripts/rag/vectors.json`에 캐시되며, 모델을 받지 못하면 BM25만으로 동작합니다.
   - 비슷한 사건을 찾는 데 씁니다. 자기 자신은 제외됩니다.
3. **사실 읽기** (`scripts/rag/facts.mjs`): `GEMINI_API_KEY`가 있으면 분류 전용 모델 `gemini-decision-2`([Decisions API](https://ai.google.dev/gemini-api/docs/decisions))에 사건마다 예/아니오 질문 8개를 묻습니다. 주민등록번호·여권·의료·금융·인증 정보가 유출됐는지, 금융·인증 정보가 암호화됐는지, 서비스가 멈췄는지입니다.
   - 모델은 등급을 정하지 않습니다. 글로 등급까지 쓰게 했을 때(`gemini-3.5-flash-lite`) 694명을 1만 명 이상으로 읽는 식의 오류가 있었습니다.
   - 무료 한도(분당 200회, 5만 토큰)에 맞춰 분당 약 70건을 보냅니다. 429·500·503은 간격을 늘려 4번까지 다시 묻고, 그래도 실패하면 정규식으로 읽은 뒤 다음 실행에서 다시 묻습니다.
4. **판정** (`scripts/rag/rules.mjs`): 읽은 사실과 피해 규모를 기준표에 대어 등급과 근거를 정합니다. 금융·정부는 `minor`가 없고, 공격자 주장만 있으면 `major`가 없습니다. 키가 없으면 사실도 정규식으로 읽습니다(`by: "rule"`).
5. **캐시 및 출력**:
   - 입력 해시 캐시: `scripts/rag/cache.json`
   - 결과 파일: `public/data/assessments.json` (`criteria`에는 실제 인용된 기준만 포함)
6. **평가** (`scripts/rag/eval.mjs`, `scripts/rag/eval.json`):
   - 60건 평가 세트에 대해 규칙 판정(`assessByRule`)과 저장된 `public/data/assessments.json` 최종 판정을 각각 채점해 두 점수를 함께 출력합니다.

## 명령

```bash
# 전체 분류(incidents.json + 판단 가능한 news.json)
npm run classify

# 임의 문장 분류 테스트
npm run classify -- "관세청 웹 해킹으로 86만 명 여권번호 유출"

# 평가 세트(scripts/rag/eval.json) 정확도 확인
npm run classify:eval

# 단위 테스트(네트워크 불필요)
npm test
```

임베딩을 끄고 BM25만 빠르게 쓰려면 `RAG_NO_EMBED=1`을 설정합니다.

## 키 설정

환경 변수 `GEMINI_API_KEY`를 설정하면 Gemini API를 호출합니다. 키는 코드·로그·캐시 파일에 저장되지 않습니다.

```powershell
# PowerShell (현재 세션)
$env:GEMINI_API_KEY = "발급받은_키"
npm run classify
```

GitHub Actions에서 사용할 때는 저장소 Secrets에 `GEMINI_API_KEY`를 등록해 전달합니다.
