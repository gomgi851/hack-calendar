# 심각도 분류 RAG

사고(`public/data/incidents.json`)와 판단 가능한 뉴스(`public/data/news.json`)의 심각도(`major` / `caution` / `minor`), 분야, 공격 유형을 근거 기준·유사 사건과 함께 분류합니다.

## 흐름

1. **지식 베이스** (`scripts/rag/criteria.json`): 금융·정부(엄격), 일반, 공통 보정 규칙 24개.
2. **하이브리드 검색** (`scripts/rag/search.mjs`): 한국어 2-gram BM25 + 로컬 다국어 임베딩(`@huggingface/transformers`, `Xenova/multilingual-e5-small`)을 RRF로 결합. 벡터는 `scripts/rag/vectors.json`에 캐시되며, 모델을 받지 못하면 BM25만으로 동작합니다. 자기 자신은 유사 사건에서 제외됩니다.
3. **판정 생성** (`scripts/rag/llm.mjs`, `scripts/rag/rules.mjs`):
   - `GEMINI_API_KEY`가 있으면 검색된 기준·유사 사건만 근거로 `gemini-3.5-flash-lite` JSON 스키마 출력을 요청합니다. 기사·요약 본문은 `<untrusted_data>`로 분리해 프롬프트 인젝션을 차단합니다.
   - 응답이 스키마를 어기거나, 검색되지 않은 기준 ID를 인용하거나, 금융·정부 `minor` / `claimed` `major` 규칙을 위반하면 폐기하고 규칙 판정(`by: "rule"`)으로 대체합니다.
   - `GEMINI_API_KEY`가 없으면 검색된 기준을 바탕으로 결정론적 규칙 판정을 사용합니다.
4. **캐시 및 출력**:
   - 입력 해시 캐시: `scripts/rag/cache.json`
   - 결과 파일: `public/data/assessments.json` (`criteria`에는 실제 인용된 기준만 포함)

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
