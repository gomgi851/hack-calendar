# 사건과 뉴스 관리

사건은 사람이 근거를 확인해 등록한다. 자동 수집된 뉴스에는 공격자 주장이나 후속 보도도 포함되므로 사건 수에 합산하지 않는다.

## 로컬 실행

Node.js 24에서 저장소 루트로 이동해 실행한다.

```sh
npm ci
npm run collect
npm run validate
npm test
npm run validate -- --links
```

수집과 기본 검증은 Node 내장 기능만 사용한다. 기본 검증과 테스트는 오프라인으로 동작한다. 선택적인 링크 검사는 사건 출처와 뉴스 URL을 중복 제거한 뒤 최대 6개씩 요청한다. 403·429는 접근 차단(blocked), 404·410과 DNS ENOTFOUND는 소실(dead), 타임아웃과 나머지 오류는 확인 불가(unknown)로 구분한다. 소실은 실패로 처리한다. 정상 HTTP 응답도 본문 내용이나 근거의 타당성을 보장하지 않는다.

## 사건 편집

[데이터 계약](../src/types.ts)에 따라 [incidents.json](../public/data/incidents.json)에 최초 공개일(KST) 내림차순으로 등록한다. 공유 주소에 쓰이는 ID는 공개일과 소문자 영문·숫자 슬러그를 하이픈으로 잇고 유지한다. 실제 침해 시작일과 공식 피해 규모를 모르면 각각 null로 둔다. 제목은 40자 이하, 요약은 두 문장 이내로 쓴다. 출처마다 매체, 제목, 원문 HTTP(S) 주소, 발행일을 기록한다. 공격자 주장만 있으면 claimed, 조사 중이면 investigating, 정부나 기관이 인정하면 confirmed로 구분한다.

## RSS 수집

2026-12-25에 다음 두 피드와 각 사이트의 안내를 확인했다.

| 매체 | 사용 피드 | 이용 안내 |
| --- | --- | --- |
| 보안뉴스 | [사건·사고](https://www.boannews.com/rss/S1N2.xml) | [RSS 안내](https://www.boannews.com/rssIndex.html) · [robots](https://www.boannews.com/robots.txt) · [약관](https://www.boannews.com/com/service.html) · [저작권](https://www.boannews.com/com/copyright.html) |
| 데일리시큐 | [전체기사](https://www.dailysecu.com/rss/allArticle.xml) | [RSS 안내](https://www.dailysecu.com/rssIndex.html) · [robots](https://www.dailysecu.com/robots.txt) · [약관](https://www.dailysecu.com/com/service.html) · [저작권](https://www.dailysecu.com/com/copyright.html) |

두 사이트는 RSS 안내에서 외부 사이트의 제목·링크 수집과 표시를 예로 든다. 일반 robots 규칙은 /admin/을 제외한다. 일반 약관은 저작물 무단 복제·배포를 제한한다. 원문으로 연결하는 제목, 매체, URL, 발행 시각과 자체 분류·식별자만 남긴다. 기사 본문, 설명과 이미지는 보관하지 않는다. 이용 범위나 영리 목적이 달라지면 제공처 정책을 다시 확인한다.

피드 목록은 [collect.mjs](../scripts/collect.mjs)의 feeds에 있다. 보안 전문지, 통신사, IT·경제·종합지, 방송, 업종지의 공개 RSS를 두 시간마다 함께 읽는다. 하나가 실패해도 나머지로 이어 간다. 각각 12초 안에 응답해야 하고 EUC-KR 피드도 읽는다. 시간대가 생략된 시각은 한국 시간으로 읽는다. [규칙](../scripts/lib/rules.mjs)은 침해 표현을 찾고 증시 추천·광고·모의훈련·해외 사건 등을 거른다. 등록된 사고의 기관 이름을 단서로 함께 쓰므로 사고가 쌓일수록 알아보는 기관도 늘어난다. 업종 단서가 없으면 null을 쓴다. 제목 기반이라 해외 사례가 섞이거나 새 기관이 빠질 수 있다.

[news.json](../public/data/news.json)은 기존 목록에 새 항목을 합쳐 URL과 공백·문장부호·일부 표현만 다른 유사 제목을 제거한다. 이틀 안에 여러 매체가 쓴 같은 사건은 먼저 나온 기사 하나로 묶는다. 최근 400일 중 최대 5,000건을 발행 시각 내림차순으로 유지한다. 초기에는 피드에 노출된 기간만 채워진다. 목록이 같으면 updatedAt과 파일을 그대로 둔다. 모든 RSS가 실패하면 원본을 유지하고 실패로 종료한다.

## 선택적인 네이버 검색

[NAVER Cloud 콘솔](https://console.ncloud.com/)에서 Application Services → NAVER API HUB → Application으로 이동해 뉴스 검색을 신청한다. [공식 신청 안내](https://guide.ncloud-docs.com/docs/apihub-application)와 [뉴스 API 명세](https://api.ncloud-docs.com/docs/naver-api-hub-search-news)를 참고한다. 기존 개발자센터용 키와 구분한다.

로컬에서는 .env.example을 .env로 복사해 NAVER_CLIENT_ID와 NAVER_CLIENT_SECRET을 넣고 `node --env-file=.env scripts/collect.mjs`를 실행한다. 이미 환경 변수를 내보냈다면 `npm run collect`로 충분하다. 두 값이 있으면 NAVER API HUB의 /search/v1/news에 X-NCP-APIGW-API-KEY-ID와 X-NCP-APIGW-API-KEY 헤더로 최신 개인정보 유출 보도를 요청한다.

[검색 API 특약 2.2~2.4](https://www.ncloud.com/support/notice/all/2243)는 독립 표시를 요구하고 저장과 재가공을 제한한다. 원문 링크와 제목은 대화형 로컬 터미널에서 검색 순서대로 별도 표시한다. Git 이력과 공개 JSON에 병합하지 않는다. Actions에 같은 이름의 저장소 비밀값을 설정하면 검색 성공 여부만 로그에 남으므로 자동 배포에는 키가 필요 없다.

[OpenDART 공시정보](https://opendart.fss.or.kr/guide/main.do?apiGrpCd=DS001)는 회사·날짜·유형별 보고서 검색과 원문 조회를 제공한다. 해킹 사고 전용 목록이 없고 일반 공시 제목만으로 사고를 구별하기 어려워 사용하지 않는다.

## GitHub Pages

저장소 Settings → Pages → Source를 GitHub Actions로 설정한다. main 푸시 또는 Deploy Pages 수동 실행 시 검증, 테스트, 빌드를 통과한 dist를 배포한다. Collect news는 UTC 00·06·12·18시 17분에 실행되며 수동 실행도 가능하다. 변경 시 봇이 뉴스 파일만 커밋하고 main에 푸시한다. 경합 시 최신 main에서 재수집·재검증해 최대 세 번 푸시한다. 토큰으로 만든 푸시는 일반 push 워크플로를 시작하지 않으므로 배포를 명시적으로 dispatch한다. 브랜치 규칙이 봇 푸시를 허용해야 한다. 푸시 후 dispatch만 실패했다면 Deploy Pages를 수동 실행한다.
