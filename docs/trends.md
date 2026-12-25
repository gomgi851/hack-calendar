# 보안 동향 데이터

## 의견과 채용

Node 24에서 `node scripts/trends/opinions.mjs`, `node scripts/trends/jobs.mjs`로 갱신한다. `node scripts/trends/validate.mjs`는 public/data/trends 아래에 존재하는 네 종류의 파일을 검사한다. 테스트는 `npm test`로 실행한다.

### 수집 범위와 이용 조건

2026-12-25 확인. 원문 링크, 원제, 매체, 게시 시각, 확인 가능한 RSS 작성자와 자체 분류·번역만 남긴다. 본문·이미지는 보관하지 않는다. 아래 외국어 제목의 한국어 표기는 번역이다.

| 제공처와 경로 | 사용 범위와 근거 |
| --- | --- |
| 보안뉴스 [오피니언](https://www.boannews.com/rss/S1N7.xml) · [전체](https://www.boannews.com/rss/allArticle.xml) · [공공·정책](https://www.boannews.com/rss/S1N3.xml) · [비즈니스](https://www.boannews.com/rss/S1N4.xml) | [RSS 안내](https://www.boannews.com/rssIndex.html)에서 외부 사이트의 제목·링크 표시 예시를 제공한다. [약관 10조](https://www.boannews.com/com/service.html)와 [저작권 정책](https://www.boannews.com/com/copyright.html)에 따라 전재하지 않는다. [robots](https://www.boannews.com/robots.txt) |
| 데일리시큐 [전체](https://www.dailysecu.com/rss/allArticle.xml) | [RSS 안내](https://www.dailysecu.com/rssIndex.html)의 제목·링크 표시 범위만 사용한다. [약관 10조](https://www.dailysecu.com/com/service.html) · [저작권 정책](https://www.dailysecu.com/com/copyright.html) · [robots](https://www.dailysecu.com/robots.txt) |
| [Troy Hunt](https://www.troyhunt.com/rss/) | [사이트 하단](https://www.troyhunt.com/)의 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)에 따라 저자와 원문을 표시한다. [robots](https://www.troyhunt.com/robots.txt) |
| [Mozilla Security Blog](https://blog.mozilla.org/security/feed/) | [사이트 정책](https://www.mozilla.org/foundation/licensing/website-content/)에 따라 별도 표시가 없는 제목과 그 번역에 [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/)을 적용한다. [robots](https://blog.mozilla.org/robots.txt) |
| [EFF Deeplinks](https://www.eff.org/rss/updates.xml) | [저작권 정책](https://www.eff.org/copyright)에 따라 자체 저작물은 별도 표시가 없으면 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). [robots](https://www.eff.org/robots.txt)의 일반 요청 간격 30초를 고려해 의견 실행당 한 번만 요청한다. |
| [NIST Cybersecurity Insights](https://www.nist.gov/blogs/cybersecurity-insights/rss.xml) | [이용 조건](https://www.nist.gov/copyrights-disclaimers)상 별도로 저작권을 표시한 자료를 제외하고 출처와 함께 이용한다. [robots](https://www.nist.gov/robots.txt) |
| [GOV.UK 연구 보고서 검색 API](https://www.gov.uk/api/search.json?q=cyber%20security%20skills&count=100&fields=title,link,public_timestamp&filter_format=research) | 영국 정부의 사이버보안 노동시장 연구 제목과 공식 링크, 공개 시각만 사용한다. [보고서](https://www.gov.uk/government/publications/cyber-security-skills-in-the-uk-labour-market-2026/cyber-security-skills-in-the-uk-labour-market-2026)의 [Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/) 적용 범위에서 제3자 자료는 제외한다. [robots](https://www.gov.uk/robots.txt) |

국내 의견은 오피니언 전용 피드와 기고·인터뷰·칼럼·시론 등 표지가 있는 제목, 해외 의견은 보안 주제와 분석·논평 표현이 함께 있는 제목을 고른다. 보도자료, 사건 속보, 출시·수상·행사·모집 안내와 정기 소식은 제외한다. 채용은 인력·채용·직무·자격증·임금 등의 표현을 찾고 자격증명 변경 등은 거른다. RSS 담당 기자가 실제 기고자라고 단정하지 않는다. 제목만으로 판단하므로 누락과 오분류가 가능하다.

각 목록에서 180일 이내 최대 300건을 최신순으로 유지한다. URL과 정규화한 제목으로 중복을 제거한다. 한 매체는 최대 75건이고 다른 매체가 있으면 3건까지 허용한 뒤 전체의 절반으로 제한한다. 첫 실행은 공개 피드의 제공 분량에서 시작하고 이후 매일 누적한다. 모든 요청이 실패하면 실패로 종료하고 기존 파일을 유지한다.

초기 외국어 제목은 직접 번역했다. 이후 `GEMINI_API_KEY`가 있으면 원제만 20건씩 gemini-3.5-flash-lite에 보내 JSON 배열로 받는다. 키가 없거나 실패하면 null로 남겨 재시도한다. 호출은 4초 이상 간격으로 두고 429·503은 최대 두 번 더 시도한다. 동일 러너의 두 수집기가 임시 디렉터리에서 한국 날짜별 호출 500회를 공유한다. 별도 러너와 다른 앱의 사용량은 합산할 수 없다. 하루 한 번 실행 시 두 파일 모두 300건 전체를 번역하고 매번 두 번 재시도해도 최대 90회다.

### 채용 통계 원문 대조표

연도는 자료의 기준 연도다. 6개 모두 연례 보고서가 같은 기준으로 비교한 값이어서 `scripts/trends/jobs.mjs`에 직접 기록했다. 다음 발간 때 정의와 수정치를 대조한다. 국내 종사자 수와 영국 온라인 공고 수는 단위와 모집단이 다르다.

| 계열 | 2023 | 2024 | 2025 | 각 연도 원문 위치 |
| --- | ---: | ---: | ---: | --- |
| 국내 정보보안 종사자(명) | 23,947 | 23,987 | 27,288 | [과기정통부·KISIA](https://eiec.kdi.re.kr/policy/materialView.do?num=291919) 첨부 R26121322.pdf 3쪽 인력 표, 정보보안 종사자 수 |
| 국내 물리보안 종사자(명) | 36,361 | 42,380 | 42,097 | [같은 발표](https://eiec.kdi.re.kr/policy/materialView.do?num=291919) 첨부 3쪽 인력 표, 물리보안 종사자 수 |
| 영국 보안 전담 직무 공고(건) | 48,492 | 32,671 | 34,932 | [DSIT 2026 보고서](https://www.gov.uk/government/publications/cyber-security-skills-in-the-uk-labour-market-2026/cyber-security-skills-in-the-uk-labour-market-2026) 4.1절 그림 4.1 앞 core cyber job postings |
| 자동화 기술 요구(%) | 9 | 11 | 15 | [같은 보고서](https://www.gov.uk/government/publications/cyber-security-skills-in-the-uk-labour-market-2026/cyber-security-skills-in-the-uk-labour-market-2026) 4.5절 그림 4.7 설명 중 automation |
| 급여 미표시(%) | 70 | 75 | 76 | [같은 보고서](https://www.gov.uk/government/publications/cyber-security-skills-in-the-uk-labour-market-2026/cyber-security-skills-in-the-uk-labour-market-2026) 4.6절 그림 4.8 앞 급여 정보가 없는 공고 비율 |
| 채용 대행사 공고(%) | 42 | 33 | 26 | [같은 보고서](https://www.gov.uk/government/publications/cyber-security-skills-in-the-uk-labour-market-2026/cyber-security-skills-in-the-uk-labour-market-2026) 4.4절 그림 4.6 앞 recruitment agency |

영국 세 비율의 분모는 모두 사이버보안이 주된 업무인 공고다. 보안 역량을 일부 요구하는 다른 직무는 포함하지 않는다. 원자료는 보고서의 Lightcast 집계다.

### 추가 자료원

[고용24 채용정보 API](https://www.work24.go.kr/cm/e/a/0110/selectOpenApiSvcInfo.do?fullApiSvcId=000000000000000000000000000000)는 직종·지역별 구인공고, 임금 형태와 급여 등을 제공한다. [기업회원으로 로그인해 OPEN-API 신청 후 심사를 거쳐 인증키를 발급](https://m.work24.go.kr/cm/e/a/0110/selectOpenApiIntro.do?bbsClCd=OosccI71O3P2dBxVz5A40Q%3D%3D)받아야 한다. 도입할 경우 재게시 조건을 확인하고 중복 공고를 제외해 날짜별 집계를 쌓아야 한다. 채용 사이트는 수집하지 않는다.

[ISC2 정책](https://www.isc2.org/policies-procedures/website-access-policy)은 자동 접근과 하위 페이지 직접 링크를 제한하므로 제외했다. 안랩 ASEC은 공개 피드를 확인했지만 제목의 외부 게시 조건을 확인하지 못해 보류했다. 이글루코퍼레이션은 인증서 검증에 실패해 제외했다.
