# 해킹 달력

국내 해킹 사고를 날짜와 분야별로 보는 달력.

**https://gomgi851.github.io/hack-calendar/**

## 실행

```bash
npm install
npm run dev
```

| 명령 | 하는 일 |
|---|---|
| `npm run build` | 타입 검사 후 `dist/` 생성 (`calendar.ics` 포함) |
| `npm test` | 테스트 |
| `npm run validate` | 데이터 형식 검사 |
| `npm run collect` | 뉴스 제목 수집 |

## 데이터

- `public/data/incidents.json`: 출처를 확인한 사고. 직접 고친다.
- `public/data/news.json`: 자동 수집한 기사 제목과 링크. 사고로 확정된 것이 아니다.
- 형식은 [`src/types.ts`](src/types.ts), 수집 방식은 [`docs/data.md`](docs/data.md).

틀린 내용은 출처 링크와 함께 [이슈](https://github.com/gomgi851/hack-calendar/issues)로 알려 주세요.

## 사용한 오픈소스

- [big-calendar](https://github.com/lramos33/big-calendar) (MIT): 월간 달력 칸 계산과 배치. [라이선스](licenses/big-calendar.txt)
- [shadcn/ui](https://github.com/shadcn-ui/ui) (MIT): 버튼 구조
- [Radix UI](https://github.com/radix-ui/primitives), [Vaul](https://github.com/emilkowalski/vaul), [date-fns](https://github.com/date-fns/date-fns) (MIT), [Lucide](https://github.com/lucide-icons/lucide) (ISC)
- [Wanted Sans](https://github.com/wanteddev/wanted-sans) (OFL 1.1)
