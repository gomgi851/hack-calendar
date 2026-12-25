import { ExternalLink, Flame, GraduationCap, Globe2, LayoutGrid, MapPin, MessagesSquare, Quote, Sprout, Star, Trophy, type LucideIcon } from "lucide-react"
import { useEffect, useState } from "react"
import { Chart } from "@/components/Chart"
import { FilterItem } from "@/components/Filters"
import { Button } from "@/components/ui/button"
import { dayLabel, groupBy, shiftDay, todayKST } from "@/lib/calendar"
import { load } from "@/lib/data"
import { TOPICS, topic } from "@/lib/topics"
import { cn } from "@/lib/utils"
import type { JobsFile, Opinion, Paper, Project, Topic, TrendFile } from "@/types"
import type { Page } from "@/lib/usePage"

/** 주소에 남는 버튼 상태 */
function useParam<T extends string>(name: string, values: readonly T[]) {
  const [value, setValue] = useState<T | null>(() => values.find((v) => v === new URLSearchParams(location.search).get(name)) ?? null)
  const set = (next: T | null) => {
    const p = new URLSearchParams(location.search)
    if (next) p.set(name, next)
    else p.delete(name)
    history.replaceState(null, "", `?${p}`)
    setValue(next)
  }
  return [value, set] as const
}

function useFile<T>(name: string) {
  const [data, setData] = useState<T | null>(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let live = true
    load<T>(`trends/${name}`).then((d) => live && setData(d), () => live && setFailed(true))
    return () => { live = false }
  }, [name, attempt])
  return { data, failed, retry: () => { setFailed(false); setAttempt((n) => n + 1) } }
}

const has = (q: string, ...text: (string | null | string[])[]) => {
  const all = text.flat().join(" ").toLowerCase()
  return q.trim().toLowerCase().split(/\s+/).every((w) => all.includes(w))
}
const count = <T,>(items: T[], f: (i: T) => boolean) => items.filter(f).length
const compact = (n: number) => new Intl.NumberFormat("ko-KR", { notation: n >= 10000 ? "compact" : "standard", maximumFractionDigits: 1 }).format(n)
const shortDate = (d: string) => d.slice(2).replaceAll("-", ".")

interface Extra { id: string; label: string; icon: LucideIcon; count: number; on: boolean; toggle: () => void }

/** 왼쪽 줄에 주제와 그 화면만의 버튼, 오른쪽에 내용 */
function Layout<T extends { topic: Topic }>({ all = [], items, picked, extras, extraLabel, render, failed, ready, retry, before }: {
  /** all: 거르기 전 전체. 여기 없는 주제는 버튼을 내지 않는다. items: 주제를 빼고 거른 결과 */
  all?: T[]; items: T[]; picked: ReturnType<typeof useParam<Topic>>; extras: Extra[]; extraLabel: string
  render: (items: T[]) => React.ReactNode; failed: boolean; ready: boolean; retry: () => void; before?: React.ReactNode
}) {
  const [now, setTopic] = picked
  const topics = TOPICS.filter((t) => now === t.id || all.some((i) => i.topic === t.id))
  const shown = now ? items.filter((i) => i.topic === now) : items
  if (failed)
    return (
      <main className="grid flex-1 place-content-center justify-items-center gap-3">
        <p className="font-semibold">목록을 불러오지 못했습니다</p>
        <Button variant="solid" onClick={retry}>다시 불러오기</Button>
      </main>
    )
  return (
    <div className="grid flex-1 grid-cols-[minmax(0,1fr)] content-start gap-4 xl:grid-cols-[164px_minmax(0,1fr)] xl:gap-x-6 2xl:gap-x-12">
      <div className="flex flex-col gap-2 xl:sticky xl:top-6 xl:gap-6 xl:self-start">
        {topics.length > 2 && <div role="group" aria-label="주제" className="grid grid-cols-5 gap-1 md:grid-cols-10 xl:flex xl:flex-col xl:gap-0.5">
          <FilterItem icon={LayoutGrid} label="전체" count={items.length} on={!now} onClick={() => setTopic(null)} />
          {topics.map((t) => <FilterItem key={t.id} icon={t.icon} label={t.label} count={count(items, (i) => i.topic === t.id)} on={now === t.id} onClick={() => setTopic(now === t.id ? null : t.id)} />)}
        </div>}
        <div role="group" aria-label={extraLabel} className="grid grid-cols-2 gap-1 md:flex xl:flex-col xl:gap-0.5">
          {extras.map((e) => <FilterItem key={e.id} row icon={e.icon} label={e.label} count={e.count} on={e.on} onClick={e.toggle} />)}
        </div>
      </div>
      <main className="flex min-w-0 flex-col gap-8">
        {before}
        {ready && (shown.length ? render(shown) : <p className="grid min-h-60 place-content-center rounded-xl bg-paper font-semibold text-soft">맞는 항목 없음</p>)}
      </main>
    </div>
  )
}

const ROW = "group grid gap-x-6 gap-y-2 rounded-xl px-5 py-4 -outline-offset-3 hover:bg-shade"
const LIST = "flex flex-col divide-y rounded-xl bg-paper"
const Out = () => <ExternalLink className="ml-1.5 inline size-4 shrink-0 align-[-2px] text-soft" aria-hidden />

function Projects({ q }: { q: string }) {
  const { data, failed, retry } = useFile<TrendFile<Project>>("projects")
  const picked = useParam("t", TOPICS.map((t) => t.id))
  const [only, setOnly] = useParam("f", ["new", "hot"] as const)
  const fresh = shiftDay(todayKST(), -90)
  const found = (data?.items ?? []).filter((p) => has(q, p.id, p.summary, p.language))
  const isNew = (p: Project) => p.createdAt >= fresh
  // 기록이 쌓이기 전에는 하루 평균 별 수로 빠르기를 어림해 순서만 정한다
  const pace = (p: Project) => p.starsWeek ?? (p.stars * 7) / Math.max(7, (Date.now() - Date.parse(p.createdAt)) / 864e5)
  const isHot = (p: Project) => pace(p) >= 200
  const items = found.filter((p) => !only || (only === "new" ? isNew(p) : isHot(p))).sort((a, b) => pace(b) - pace(a))
  return (
    <Layout
      all={data?.items} items={items} picked={picked} failed={failed} ready={!!data} retry={retry} extraLabel="고르기"
      extras={[
        { id: "new", label: "신규", icon: Sprout, count: count(found, isNew), on: only === "new", toggle: () => setOnly(only === "new" ? null : "new") },
        { id: "hot", label: "급상승", icon: Flame, count: count(found, isHot), on: only === "hot", toggle: () => setOnly(only === "hot" ? null : "hot") },
      ]}
      render={(list) => (
        <ul className={LIST}>
          {list.map((p) => {
            const [owner, name] = p.id.split("/")
            return (
              <li key={p.id}>
                <a href={p.url} target="_blank" rel="noreferrer" className={cn(ROW, "sm:grid-cols-[minmax(0,1fr)_auto]")}>
                  <span className="min-w-0">
                    <span className="block text-lg leading-snug font-extrabold tracking-tight"><span className="mr-1.5 text-[15px] font-semibold text-soft">{owner}</span>{name}<Out /></span>
                    <span className="mt-0.5 block text-[15px] leading-relaxed">{p.summary}</span>
                  </span>
                  <span className="flex items-center gap-x-5 text-[15px] sm:justify-end">
                    <span className="font-medium text-soft sm:w-24 sm:text-right">{p.language}</span>
                    <time dateTime={p.createdAt} className="font-medium text-soft sm:w-20 sm:text-right">{shortDate(p.createdAt)}</time>
                    <span className="flex items-center justify-end gap-1.5 text-lg font-extrabold max-sm:ml-auto sm:w-24"><Star className="size-4 text-soft" aria-label="별" />{compact(p.stars)}</span>
                    {list.some((x) => x.starsWeek !== null) && <span title="최근 7일" className="w-16 text-right font-bold text-alert">{p.starsWeek ? `+${compact(p.starsWeek)}` : ""}</span>}
                  </span>
                </a>
              </li>
            )
          })}
        </ul>
      )}
    />
  )
}

const SIGNALS: { id: Paper["signals"][number]; label: string; icon: LucideIcon }[] = [
  { id: "award", label: "수상", icon: Trophy },
  { id: "top-venue", label: "주요 학회", icon: GraduationCap },
  { id: "cited", label: "많이 인용", icon: Quote },
  { id: "discussed", label: "화제", icon: MessagesSquare },
]

function Papers({ q }: { q: string }) {
  const { data, failed, retry } = useFile<TrendFile<Paper>>("papers")
  const picked = useParam("t", TOPICS.map((t) => t.id))
  const [signal, setSignal] = useParam("f", SIGNALS.map((s) => s.id))
  const found = (data?.items ?? []).filter((p) => has(q, p.title, p.summary, p.venue, p.authors))
  return (
    <Layout
      all={data?.items} items={found.filter((p) => !signal || p.signals.includes(signal))} picked={picked} failed={failed} ready={!!data} retry={retry} extraLabel="주목 근거"
      extras={SIGNALS.filter((s) => data?.items.some((p) => p.signals.includes(s.id))).map((s) => ({ ...s, count: count(found, (p) => p.signals.includes(s.id)), on: signal === s.id, toggle: () => setSignal(signal === s.id ? null : s.id) }))}
      render={(list) => [...groupBy(list, (p) => p.publishedAt.slice(0, 7))].map(([m, papers]) => (
        <section key={m}>
          <Month month={m} />
          <ul className={LIST}>
            {papers.map((p) => (
              <li key={p.id}>
                <a href={p.url} target="_blank" rel="noreferrer" className={cn(ROW, "lg:grid-cols-[minmax(0,1fr)_auto]")}>
                  <span className="min-w-0">
                    <span className="block text-[17px] leading-snug font-extrabold">{p.summary}<Out /></span>
                    <span lang="en" className="mt-1 block text-[15px] leading-snug text-soft">{p.title}</span>
                  </span>
                  <span className="flex flex-wrap items-center gap-2 text-sm font-semibold lg:justify-end">
                    {p.venue && <span className="text-soft">{p.venue}</span>}
                    {!!p.citations && <span className="text-soft">인용 {compact(p.citations)}</span>}
                    {SIGNALS.filter((s) => (s.id === "award" || s.id === "discussed") && p.signals.includes(s.id)).map((s) => <span key={s.id} className={cn("inline-flex h-7 items-center gap-1 rounded-md px-2 text-[13px] font-bold", s.id === "award" ? "bg-heat-2" : "bg-shade")}><s.icon className="size-3.5" aria-hidden />{s.label}</span>)}
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      ))}
    />
  )
}

const Month = ({ month }: { month: string }) => (
  <h2 className="mb-3 text-2xl font-black tracking-tight"><span className="mr-1.5 text-base font-bold text-soft">{month.slice(0, 4)}</span>{Number(month.slice(5))}월</h2>
)

function Articles({ list }: { list: Opinion[] }) {
  return [...groupBy(list, (o) => o.publishedAt.slice(0, 7))].map(([m, inMonth]) => (
    <section key={m}>
      <Month month={m} />
      <ul className={LIST}>
        {inMonth.map((o) => (
          <li key={o.id}>
            <a href={o.url} target="_blank" rel="noreferrer" className={cn(ROW, "sm:grid-cols-[minmax(0,1fr)_auto]")}>
              <span className="min-w-0">
                <span className="block text-[17px] leading-snug font-extrabold">{o.titleKo ?? o.title}<Out /></span>
                {o.titleKo && <span lang="en" className="mt-1 block text-[15px] leading-snug text-soft">{o.title}</span>}
              </span>
              <span className="flex items-center gap-x-4 text-[15px] font-semibold sm:justify-end">
                <span className="hidden text-soft xl:inline">{topic(o.topic).label}</span>
                <span>{[o.author, o.publisher].filter((x, i, all) => x && all.indexOf(x) === i).join(", ")}</span>
                <time dateTime={o.publishedAt} title={dayLabel(o.publishedAt.slice(0, 10))} className="font-medium text-soft">{shortDate(o.publishedAt.slice(0, 10))}</time>
              </span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  ))
}

const REGIONS = [{ id: "kr", label: "국내", icon: MapPin }, { id: "global", label: "해외", icon: Globe2 }] as const

function Opinions({ q }: { q: string }) {
  const { data, failed, retry } = useFile<TrendFile<Opinion>>("opinions")
  return <ArticlePage q={q} items={data?.items} failed={failed} retry={retry} />
}

function Jobs({ q }: { q: string }) {
  const { data, failed, retry } = useFile<JobsFile>("jobs")
  return <ArticlePage q={q} items={data?.items} series={data?.series} failed={failed} retry={retry} />
}

function ArticlePage({ q, items = [], series = [], failed, retry }: { q: string; items?: Opinion[]; series?: JobsFile["series"]; failed: boolean; retry: () => void }) {
  const picked = useParam("t", TOPICS.map((t) => t.id))
  const [region, setRegion] = useParam("f", ["kr", "global"] as const)
  const found = items.filter((o) => has(q, o.title, o.titleKo, o.author, o.publisher))
  const charts = series.filter((s) => (!region || s.region === region) && has(q, s.label, s.source.publisher))
  return (
    <Layout
      all={items} items={found.filter((o) => !region || o.region === region)} picked={picked} failed={failed} ready={items.length > 0} retry={retry} extraLabel="지역"
      extras={REGIONS.map((r) => ({ ...r, count: count(found, (o) => o.region === r.id), on: region === r.id, toggle: () => setRegion(region === r.id ? null : r.id) }))}
      before={charts.length > 0 && !picked[0] && <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">{charts.map((s) => <Chart key={s.id} series={s} />)}</div>}
      render={(list) => <Articles list={list} />}
    />
  )
}

export default function Trends({ page, q }: { page: Exclude<Page, "incidents">; q: string }) {
  const View = { projects: Projects, papers: Papers, opinions: Opinions, jobs: Jobs }[page]
  return <View key={page} q={q} />
}
