import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react"
import { DayPanel } from "@/components/DayPanel"
import { Filters, toggle } from "@/components/Filters"
import { ListView } from "@/components/ListView"
import { MonthNav } from "@/components/MonthNav"
import { MonthView } from "@/components/MonthView"
import { CalendarTools, Subscribe, ThemeButton, TopBar } from "@/components/TopBar"
import { FilterSheet } from "@/components/FilterSheet"
import { Button } from "@/components/ui/button"
import { Segments } from "@/components/ui/segments"
import { findIncident, groupBy, matches, newsDate, shiftMonth, todayKST } from "@/lib/calendar"
import { load } from "@/lib/data"
import { ATTACKS, CATEGORIES } from "@/lib/meta"
import { SEVERITIES, TAG, toCases } from "@/lib/severity"
import { saveCats, useAppState } from "@/lib/useAppState"
import { PAGES, TREND_PAGES, usePage, type Page, type TrendPage } from "@/lib/usePage"
import { swipe } from "@/lib/swipe"
import { usePhone } from "@/lib/usePhone"
import { cn } from "@/lib/utils"
import type { AssessmentFile, Case, Incident, NewsFile, NewsItem } from "@/types"

const Summary = lazy(() => import("@/pages/Summary"))
const Trends = lazy(() => import("@/pages/Trends"))

/** 화면 틀: 여백과 폭. 좁은 화면은 아래 탭 자리를 비운다 */
const FRAME = "mx-auto flex min-h-dvh max-w-[1760px] flex-col gap-4 p-5 max-sm:gap-6 max-sm:pt-3 max-sm:pb-[calc(7rem+env(safe-area-inset-bottom))] xl:gap-6 xl:p-6 2xl:px-10"

export default function App() {
  const [page, go] = usePage()
  if (page === "incidents") return <Incidents onPage={go} />
  if (page === "summary") return <SummaryFrame onPage={go} />
  return <TrendFrame key={page} page={page} onPage={go} />
}

function SummaryFrame({ onPage }: { onPage: (p: Page, search?: string) => void }) {
  const { data, failed, retry } = useIncidents()
  if (failed) return <Failed retry={retry} />
  return (
    <div className={FRAME} aria-busy={!data}>
      <TopBar page="summary" onPage={onPage} q="" onSearch={() => {}} onHome={() => onPage("incidents")} />
      <Suspense>{data && <Summary cases={data.incidents} onOpen={(search) => onPage("incidents", search)} />}</Suspense>
    </div>
  )
}

function TrendFrame({ page, onPage }: { page: TrendPage; onPage: (p: Page) => void }) {
  const [q, setQ] = useState("")
  const [filter, setFilter] = useState<HTMLElement | null>(null)
  return (
    <div className={FRAME}>
      <TopBar page={page} onPage={onPage} q={q} onSearch={setQ} onHome={() => onPage("incidents")} filter={<span ref={setFilter} className="contents" />} />
      <PhoneTrendTabs page={page} onPage={onPage} />
      <Suspense><Trends page={page} q={q} filterSlot={filter} /></Suspense>
    </div>
  )
}

/** 휴대폰의 '동향' 탭 안에서 프로젝트·논문·의견을 오간다 */
function PhoneTrendTabs({ page, onPage }: { page: Page; onPage: (p: Page) => void }) {
  if (!TREND_PAGES.includes(page)) return null
  return <Segments label="동향" value={page} onChange={onPage} className="sm:hidden" items={PAGES.filter((p) => TREND_PAGES.includes(p.id))} />
}

function useIncidents() {
  const [data, setData] = useState<{ incidents: Case[]; news: NewsItem[] } | null>(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let live = true
    Promise.all([
      load<Incident[]>("incidents"),
      load<NewsFile>("news").then((n) => n.items, () => []), // 뉴스가 없어도 달력은 뜬다
      load<AssessmentFile>("assessments").catch(() => null),
    ]).then(
      ([incidents, news, assessments]) => {
        if (!live) return
        const cases = toCases(incidents, assessments)
        const linked = news.map((n): NewsItem => ({ ...n, severity: assessments?.items[n.id]?.severity, incident: findIncident(n, cases) }))
        // 등록된 사고를 다룬 기사는 그 사고의 출처에도 보인다
        for (const { incident, title, publisher, url, publishedAt } of linked)
          if (incident && incident.sources.length < 8 && !incident.sources.some((s) => s.url === url || s.publisher === publisher)) incident.sources = [...incident.sources, { title, publisher, url, publishedAt: publishedAt.slice(0, 10) }]
        setData({ incidents: cases, news: linked })
      },
      () => live && setFailed(true),
    )
    return () => { live = false }
  }, [attempt])

  return { data, failed, retry: () => { setFailed(false); setAttempt((n) => n + 1) } }
}

function Failed({ retry }: { retry: () => void }) {
  return (
    <main className="grid h-dvh place-content-center justify-items-center gap-3">
      <p className="font-semibold">사고 목록을 불러오지 못했습니다</p>
      <Button variant="solid" onClick={retry}>다시 불러오기</Button>
    </main>
  )
}

function Incidents({ onPage }: { onPage: (p: Page) => void }) {
  const { data, failed, retry } = useIncidents()
  if (failed) return <Failed retry={retry} />
  return data ? <Calendar {...data} onPage={onPage} /> : <Loading onPage={onPage} />
}

/** 불러오는 동안 같은 자리에 빈 칸을 깔아 화면이 튀지 않게 한다 */
function Loading({ onPage }: { onPage: (p: Page) => void }) {
  return (
    <div className={cn(FRAME, "lg:h-dvh lg:min-h-[640px]")} aria-busy>
      <TopBar page="incidents" onPage={onPage} q="" onSearch={() => {}} onHome={() => {}} />
      <div aria-hidden className="grid flex-1 animate-pulse content-start gap-4 motion-reduce:animate-none lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-x-6 xl:grid-cols-[164px_minmax(0,960px)_minmax(340px,1fr)] 2xl:gap-x-12">
        <div className="hidden flex-col gap-1.5 xl:flex">{Array.from({ length: 8 }, (_, i) => <span key={i} className="h-9 rounded-lg bg-paper" />)}</div>
        <div className="flex flex-col gap-4">
          <span className="h-11 w-52 rounded-lg bg-paper" />
          <span className="h-24 rounded-lg bg-paper/60 max-sm:hidden" />
          <div className="grid auto-rows-[54px] grid-cols-7 gap-1.5 sm:auto-rows-[94px]">{Array.from({ length: 35 }, (_, i) => <span key={i} className="rounded-lg bg-paper" />)}</div>
        </div>
        <span className="hidden h-[480px] rounded-xl bg-paper lg:block" />
      </div>
    </div>
  )
}

function Calendar({ incidents, news, onPage }: { incidents: Case[]; news: NewsItem[]; onPage: (p: Page) => void }) {
  const today = useMemo(todayKST, [])
  const thisMonth = today.slice(0, 7)
  const [s, set] = useAppState(incidents, today)
  const phone = usePhone()
  const panel = useRef<HTMLElement>(null)

  const q = s.q.trim()
  const { shown, catCount, attackCount, levelCount, total } = useMemo(() => {
    const found = q ? incidents.filter((i) => matches(i, q)) : incidents
    const cat = (i: Incident) => !s.cats.length || s.cats.includes(i.category)
    const atk = (i: Incident) => !s.attacks.length || s.attacks.includes(i.attack)
    const lev = (i: Case) => !s.levels.length || s.levels.includes(i.severity)
    const exceptCat = found.filter((i) => atk(i) && lev(i))
    const count = <K,>(list: Case[], f: (i: Case) => K) =>
      list.reduce((m, i) => m.set(f(i), (m.get(f(i)) ?? 0) + 1), new Map<K, number>())
    return {
      shown: exceptCat.filter(cat),
      // 각 버튼의 숫자는 다른 필터만 적용한 결과
      catCount: count(exceptCat, (i) => i.category),
      attackCount: count(found.filter((i) => cat(i) && lev(i)), (i) => i.attack),
      levelCount: count(found.filter((i) => cat(i) && atk(i)), (i) => i.severity),
      total: exceptCat.length,
    }
  }, [incidents, q, s.cats, s.attacks, s.levels])

  const byDay = useMemo(() => groupBy(shown, (i) => i.date), [shown])
  const byMonth = useMemo(() => groupBy(shown, (i) => i.date.slice(0, 7)), [shown])
  const newsByDay = useMemo(() => groupBy(news, newsDate), [news])
  const firstMonth = incidents.at(-1)?.date.slice(0, 7) ?? thisMonth

  // 휴대폰은 달력 아래에 그날 사고가 바로 이어지므로 목록 보기를 따로 두지 않는다
  const view = q ? "list" : phone ? "month" : s.view
  const allDayNews = newsByDay.get(s.date) ?? []
  // 다른 날 등록된 사고의 후속 보도. 그날 사고의 기사는 사고 안의 출처로 충분하다
  const followed = shown.filter((i) => i.date !== s.date && allDayNews.some((n) => n.incident === i))
  const dayNews = allDayNews.filter((n) =>
    !n.incident && !s.attacks.length && (!s.cats.length || (n.category && s.cats.includes(n.category))) && (!s.levels.length || (n.severity && s.levels.includes(n.severity))))

  const pickDate = (date: string) => {
    const month = date.slice(0, 7)
    set({ date, id: null, month: month < firstMonth ? firstMonth : month })
    // 좁은 화면에서는 사고 목록이 달력 아래에 있다
    requestAnimationFrame(() => {
      const top = panel.current?.getBoundingClientRect().top ?? 0
      if (top < 0) panel.current?.scrollIntoView()
      else if (top > innerHeight * 0.75) panel.current?.scrollIntoView({ block: "end", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" })
    })
  }
  /** 달을 옮기면 그 달의 가장 최근 사고 날짜를 연다 */
  const goMonth = (month: string) => {
    if (month < firstMonth || month > thisMonth) return
    set({ month, date: byMonth.get(month)?.[0].date ?? (month === thisMonth ? today : `${month}-01`), id: null })
  }
  const prev = shown.find((i) => i.date < s.date)?.date
  const next = shown.findLast((i) => i.date > s.date)?.date
  const setCats = (cats: Case["category"][]) => { saveCats(cats); set({ cats }) }
  const goIncident = (i: Case) => {
    const visible = shown.some((x) => x.id === i.id)
    set({ id: i.id, date: i.date, month: i.date.slice(0, 7), view: "month", q: "", ...(visible ? {} : { cats: [], attacks: [], levels: [] }) })
  }
  const goToday = () => set({ date: today, month: thisMonth, id: null })
  const goHome = () => set({ date: today, month: thisMonth, id: null, q: "", view: "month" })

  return (
    <div className={cn(FRAME, "lg:h-dvh lg:min-h-[640px]")}>
      <TopBar page="incidents" onPage={onPage} q={s.q} onSearch={(v) => set({ q: v })} onHome={goHome} filter={
        <FilterSheet total={shown.length} onReset={() => { setCats([]); set({ attacks: [], levels: [] }) }} groups={[
          { label: "심각도", items: SEVERITIES.map((l) => ({ ...l, tag: TAG[l.id], count: levelCount.get(l.id) ?? 0, on: s.levels.includes(l.id), toggle: () => set({ levels: toggle(s.levels, l.id) }) })) },
          { label: "분야", items: CATEGORIES.map((c) => ({ ...c, count: catCount.get(c.id) ?? 0, on: s.cats.includes(c.id), toggle: () => setCats(toggle(s.cats, c.id)) })) },
          // 넓은 화면에서 만든 주소로 들어와 이미 켜져 있을 때만 끌 수 있게 보인다
          ...(s.attacks.length ? [{ label: "공격 유형", items: ATTACKS.filter((x) => s.attacks.includes(x.id)).map((x) => ({ ...x, count: attackCount.get(x.id) ?? 0, on: true, toggle: () => set({ attacks: toggle(s.attacks, x.id) }) })) }] : []),
        ]} />
      }>
        <CalendarTools view={view} onView={(v) => set({ view: v, q: "" })} />
      </TopBar>
      {/* 좁을 때: 달, 필터, 달력, 그날 사고 순서. xl 부터 필터가 왼쪽 줄로 간다 */}
      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] content-start gap-4 max-sm:gap-5 lg:content-stretch lg:gap-x-6 lg:grid-cols-[minmax(0,1fr)_320px] lg:grid-rows-[auto_auto_minmax(0,1fr)] xl:grid-cols-[164px_minmax(0,960px)_minmax(340px,1fr)] xl:grid-rows-[auto_minmax(0,1fr)] xl:gap-x-6 xl:gap-y-5 2xl:gap-x-12">
        {!q && (
          <div className={cn("xl:col-start-2 xl:row-start-1", view === "list" && "max-w-6xl lg:col-span-2")}>
            <MonthNav month={s.month} first={firstMonth} last={thisMonth} byMonth={byMonth} onStep={(n) => goMonth(shiftMonth(s.month, n))} onMonth={goMonth} onToday={goToday} />
          </div>
        )}
        <div className={cn("min-h-0 max-sm:hidden xl:col-span-1 xl:col-start-1 xl:row-span-2 xl:row-start-1", view === "list" && "lg:col-span-2")}>
          <Filters
            cats={s.cats} attacks={s.attacks} levels={s.levels} catCount={catCount} attackCount={attackCount} levelCount={levelCount} total={total}
            onCats={setCats} onAttacks={(attacks) => set({ attacks })} onLevels={(levels) => set({ levels })}
          />
        </div>
        {view === "month" ? (
          <>
            <main {...(phone && swipe(() => goMonth(shiftMonth(s.month, -1)), () => goMonth(shiftMonth(s.month, 1))))} className="flex min-h-0 touch-pan-y touch-pinch-zoom flex-col lg:overflow-y-auto xl:col-start-2 xl:row-start-2">
              <MonthView month={s.month} date={s.date} today={today} byDay={byDay} onDate={pickDate} />
            </main>
            <aside ref={panel} {...(phone && swipe(() => prev && pickDate(prev), () => next && pickDate(next)))} aria-label="선택한 날" className="min-h-0 touch-pan-y touch-pinch-zoom overflow-hidden rounded-xl bg-paper max-sm:mt-2 max-sm:overflow-visible max-sm:bg-transparent lg:flex lg:max-h-full lg:min-h-[480px] lg:flex-col lg:self-start lg:col-start-2 lg:row-span-3 lg:row-start-1 xl:col-start-3 xl:row-span-2">
              <DayPanel
                date={s.date}
                incidents={byDay.get(s.date) ?? []}
                followed={followed}
                news={dayNews}
                openId={s.id}
                prev={prev}
                next={next}
                onOpen={(id) => set({ id })}
                onIncident={goIncident}
                onDate={pickDate}
              />
            </aside>
          </>
        ) : (
          <main key={q ? "q" : s.month} className={cn("min-h-0 lg:col-span-2 lg:overflow-y-auto xl:col-start-2", q ? "lg:row-span-2" : "xl:row-start-2")}>
            <ListView
              incidents={q ? shown : (byMonth.get(s.month) ?? [])}
              months={!!q}
              openId={s.id}
              onOpen={(i, open) => set({ id: open ? i.id : null, date: i.date, month: i.date.slice(0, 7) })}
              onIncident={goIncident}
              onReset={() => { setCats([]); set({ q: "", attacks: [], levels: [] }) }}
            />
          </main>
        )}
      </div>
      <footer className="flex flex-wrap gap-2 pt-4 sm:hidden"><Subscribe label /><ThemeButton text /></footer>
    </div>
  )
}
