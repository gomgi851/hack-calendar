import { useEffect, useMemo, useState } from "react"
import { Drawer } from "vaul"
import { DayPanel } from "@/components/DayPanel"
import { Filters } from "@/components/Filters"
import { Header } from "@/components/Header"
import { ListView } from "@/components/ListView"
import { MonthStrip } from "@/components/MonthStrip"
import { MonthView } from "@/components/MonthView"
import { YearView } from "@/components/YearView"
import { Button } from "@/components/ui/button"
import { dayLabel, groupBy, matches, monthRange, newsDate, shiftMonth, todayKST } from "@/lib/calendar"
import { bySeverity, severity } from "@/lib/severity"
import { useAppState } from "@/lib/useAppState"
import type { Incident, NewsFile, NewsItem } from "@/types"

const load = async <T,>(name: string): Promise<T> => {
  const r = await fetch(`${import.meta.env.BASE_URL}data/${name}.json`, { cache: "no-cache" })
  if (!r.ok) throw new Error(`${name} ${r.status}`)
  return r.json()
}

export default function App() {
  const [data, setData] = useState<{ incidents: Incident[]; news: NewsItem[] } | null>(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let live = true
    Promise.all([
      load<Incident[]>("incidents"),
      load<NewsFile>("news").then((n) => n.items, () => []), // 뉴스가 없어도 달력은 뜬다
    ]).then(
      ([incidents, news]) => live && setData({ incidents: incidents.sort((a, b) => b.date.localeCompare(a.date) || bySeverity(a, b)), news }),
      () => live && setFailed(true),
    )
    return () => { live = false }
  }, [attempt])

  if (failed)
    return (
      <main className="grid h-dvh place-content-center justify-items-center gap-3">
        <p className="font-semibold">사고 목록을 불러오지 못했습니다</p>
        <Button variant="solid" onClick={() => { setFailed(false); setAttempt((n) => n + 1) }}>다시 불러오기</Button>
      </main>
    )
  return data && <Calendar {...data} />
}

const wide = "(min-width: 1024px)"
function useWide() {
  const [on, set] = useState(() => matchMedia(wide).matches)
  useEffect(() => {
    const mq = matchMedia(wide)
    const f = () => set(mq.matches)
    mq.addEventListener("change", f)
    return () => mq.removeEventListener("change", f)
  }, [])
  return on
}

function Calendar({ incidents, news }: { incidents: Incident[]; news: NewsItem[] }) {
  const today = useMemo(todayKST, [])
  const thisMonth = today.slice(0, 7)
  const [s, set] = useAppState(incidents, today)
  const isWide = useWide()
  const [sheet, setSheet] = useState(() => !!s.id)

  const q = s.q.trim()
  const { shown, catCount, attackCount, levelCount, total } = useMemo(() => {
    const found = q ? incidents.filter((i) => matches(i, q)) : incidents
    const cat = (i: Incident) => !s.cats.length || s.cats.includes(i.category)
    const atk = (i: Incident) => !s.attacks.length || s.attacks.includes(i.attack)
    const lev = (i: Incident) => !s.levels.length || s.levels.includes(severity(i))
    const exceptCat = found.filter((i) => atk(i) && lev(i))
    const count = <K,>(list: Incident[], f: (i: Incident) => K) =>
      list.reduce((m, i) => m.set(f(i), (m.get(f(i)) ?? 0) + 1), new Map<K, number>())
    return {
      shown: exceptCat.filter(cat),
      // 각 버튼의 숫자는 다른 필터만 적용한 결과
      catCount: count(exceptCat, (i) => i.category),
      attackCount: count(found.filter((i) => cat(i) && lev(i)), (i) => i.attack),
      levelCount: count(found.filter((i) => cat(i) && atk(i)), severity),
      total: exceptCat.length,
    }
  }, [incidents, q, s.cats, s.attacks, s.levels])

  const byDay = useMemo(() => groupBy(shown, (i) => i.date), [shown])
  const byMonth = useMemo(() => groupBy(shown, (i) => i.date.slice(0, 7)), [shown])
  const newsByDay = useMemo(() => groupBy(news, newsDate), [news])
  const firstMonth = incidents.at(-1)?.date.slice(0, 7) ?? thisMonth
  const months = useMemo(() => monthRange(firstMonth, thisMonth), [firstMonth, thisMonth])

  const view = q ? "list" : s.view
  const yearly = view === "year"
  const year = s.month.slice(0, 4)
  const clamp = (m: string) => (m < firstMonth ? firstMonth : m > thisMonth ? thisMonth : m)

  const dayIncidents = byDay.get(s.date) ?? []
  const cur = shown.findIndex((i) => i.id === s.id)
  const newer = cur >= 0 ? shown[cur - 1] : shown.findLast((i) => i.date > s.date)
  const older = cur >= 0 ? shown[cur + 1] : shown.find((i) => i.date < s.date)

  const pickDate = (date: string) => {
    set({ date, id: null, month: clamp(date.slice(0, 7)) })
    setSheet(true)
  }
  const pick = (i: Incident) => {
    set({ date: i.date, id: i.id, month: i.date.slice(0, 7) })
    setSheet(true)
  }
  const goMonth = (month: string) => set({ month, view: "month", q: "" })

  const panel = (
    <DayPanel
      date={s.date}
      incidents={dayIncidents}
      news={(newsByDay.get(s.date) ?? []).filter((n) => !s.cats.length || (n.category && s.cats.includes(n.category)))}
      activeId={s.id}
      prev={older ?? null}
      next={newer ?? null}
      onIncident={pick}
    />
  )

  return (
    <div className="mx-auto flex min-h-dvh max-w-[1720px] flex-col gap-2.5 p-2.5 sm:p-4 lg:h-dvh lg:min-h-[680px]">
      <Header
        title={yearly ? `${year}년` : `${year}년 ${Number(s.month.slice(5))}월`}
        count={yearly ? shown.filter((i) => i.date.startsWith(year)).length : (byMonth.get(s.month)?.length ?? 0)}
        unit={yearly ? "해" : "달"}
        canPrev={yearly ? year > firstMonth.slice(0, 4) : s.month > firstMonth}
        canNext={yearly ? year < thisMonth.slice(0, 4) : s.month < thisMonth}
        onStep={(n) => set({ month: clamp(shiftMonth(s.month, yearly ? n * 12 : n)), q: "", view: yearly ? "year" : "month" })}
        onToday={() => set({ date: today, month: thisMonth, id: null, q: "", view: yearly ? "year" : "month" })}
        view={view}
        onView={(v) => set({ view: v, q: "" })}
        q={s.q}
        onSearch={(v) => set({ q: v })}
      />
      <Filters
        cats={s.cats} attacks={s.attacks} catCount={catCount} attackCount={attackCount} levels={s.levels} levelCount={levelCount} total={total}
        onCats={(cats) => set({ cats })} onAttacks={(attacks) => set({ attacks })} onLevels={(levels) => set({ levels })}
      />
      <div className="grid min-h-0 flex-1 gap-2.5 lg:grid-cols-[minmax(0,1fr)_minmax(320px,25vw)]">
        <main className={yearly ? "min-h-0 lg:overflow-y-auto lg:rounded-xl" : "min-h-0"}>
          {view === "month" && <MonthView month={s.month} date={s.date} today={today} activeId={s.id} byDay={byDay} onDate={pickDate} onIncident={pick} />}
          {view === "year" && <YearView year={year} date={s.date} today={today} byDay={byDay} onDate={pickDate} onMonth={goMonth} />}
          {view === "list" && <ListView incidents={shown} activeId={s.id} onIncident={pick} onReset={() => set({ q: "", cats: [], attacks: [], levels: [] })} />}
        </main>
        {isWide && <aside aria-label="선택한 날" className="min-h-0 overflow-hidden rounded-xl bg-paper">{panel}</aside>}
      </div>
      {view !== "list" && <MonthStrip months={months} month={s.month} byMonth={byMonth} onMonth={goMonth} />}

      {!isWide && (
        <Drawer.Root open={sheet} onOpenChange={setSheet}>
          <Drawer.Portal>
            <Drawer.Overlay className="fixed inset-0 z-40 bg-black/45" />
            <Drawer.Content aria-describedby={undefined} className="fixed inset-x-0 bottom-0 z-50 flex h-[78dvh] flex-col rounded-t-2xl bg-paper pb-[env(safe-area-inset-bottom)] text-ink outline-none">
              <Drawer.Handle className="mt-2.5 !bg-line" />
              <Drawer.Title className="sr-only">{dayLabel(s.date)}</Drawer.Title>
              <div className="min-h-0 flex-1">{panel}</div>
            </Drawer.Content>
          </Drawer.Portal>
        </Drawer.Root>
      )}
    </div>
  )
}
