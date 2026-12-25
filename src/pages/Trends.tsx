import {
  AlertTriangle, BookOpen, BriefcaseBusiness, Building2, ExternalLink, Flame, Globe2, GraduationCap,
  LayoutGrid, MapPin, MessagesSquare, Quote, ShieldAlert, Sparkles, Sprout, Star, Trophy, UserCheck, UserPlus,
  type LucideIcon,
} from "lucide-react"
import { useEffect, useState } from "react"
import { Chart } from "@/components/Chart"
import { FilterItem } from "@/components/Filters"
import { productName, vulnType } from "@/lib/vuln"
import { Button } from "@/components/ui/button"
import { dayLabel, groupBy, shiftDay, shortDay, todayKST } from "@/lib/calendar"
import { load } from "@/lib/data"
import { TOPICS, topic } from "@/lib/topics"
import { cn } from "@/lib/utils"
import type { Advisory, JobPosting, JobsFile, Opinion, Paper, Project, Topic, TrendFile } from "@/types"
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

const has = (q: string, ...text: (string | null | undefined | string[])[]) => {
  const all = text.flat().filter(Boolean).join(" ").toLowerCase()
  return q.trim().toLowerCase().split(/\s+/).every((w) => all.includes(w))
}
const count = <T,>(items: T[], f: (i: T) => boolean) => items.filter(f).length
const compact = (n: number) => new Intl.NumberFormat("ko-KR", { notation: n >= 10000 ? "compact" : "standard", maximumFractionDigits: 1 }).format(n)
const shortDate = (d: string) => d.slice(2).replaceAll("-", ".")

interface Extra { id: string; label: string; icon: LucideIcon; count: number; on: boolean; toggle: () => void }

/** 왼쪽 줄에 주제와 그 화면만의 버튼, 오른쪽에 내용 */
function Layout<T extends { topic: Topic }>({ all = [], items, picked, extras, extraLabel, render, failed, ready, retry, before, after }: {
  /** all: 거르기 전 전체. 여기 없는 주제는 버튼을 내지 않는다. items: 주제를 빼고 거른 결과 */
  all?: T[]; items: T[]; picked: ReturnType<typeof useParam<Topic>>; extras: Extra[]; extraLabel: string
  render: (items: T[]) => React.ReactNode; failed: boolean; ready: boolean; retry: () => void; before?: React.ReactNode; after?: React.ReactNode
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
        {topics.length > 2 && <div role="group" aria-label="주제" className="-mx-3 flex gap-1 overflow-x-auto px-3 [scrollbar-width:none] sm:mx-0 sm:px-0 md:grid md:grid-cols-10 xl:flex xl:flex-col xl:gap-0.5">
          <FilterItem icon={LayoutGrid} label="전체" count={items.length} on={!now} onClick={() => setTopic(null)} />
          {topics.map((t) => <FilterItem key={t.id} icon={t.icon} label={t.label} count={count(items, (i) => i.topic === t.id)} on={now === t.id} onClick={() => setTopic(now === t.id ? null : t.id)} />)}
        </div>}
        <div role="group" aria-label={extraLabel} className="-mx-3 flex gap-1 overflow-x-auto px-3 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0 xl:flex-col xl:flex-nowrap xl:gap-0.5">
          {extras.map((e) => <FilterItem key={e.id} row icon={e.icon} label={e.label} count={e.count} on={e.on} onClick={e.toggle} />)}
        </div>
      </div>
      <main className="flex max-w-6xl min-w-0 flex-col gap-8">
        {before}
        {!ready && <div aria-busy aria-label="불러오는 중" className="flex animate-pulse flex-col gap-2 motion-reduce:animate-none">{Array.from({ length: 7 }, (_, i) => <span key={i} className="h-20 rounded-xl bg-paper" />)}</div>}
        {ready && (shown.length ? render(shown) : <p className="grid min-h-60 place-content-center rounded-xl bg-paper font-semibold text-soft">맞는 항목 없음</p>)}
        {after}
      </main>
    </div>
  )
}

const ROW = "group grid gap-x-6 gap-y-2 rounded-xl px-5 py-4 -outline-offset-3 hover:bg-shade"
const LIST = "flex flex-col divide-y rounded-xl bg-paper"
const Out = () => <ExternalLink className="ml-1.5 inline size-4 shrink-0 align-[-2px] text-soft" aria-hidden />

const ADV_FILTERS = [
  { id: "kr", label: "국내 KISA", icon: MapPin, match: (a: Advisory) => a.region === "kr" },
  { id: "kev", label: "실제 악용", icon: ShieldAlert, match: (a: Advisory) => a.kind === "kev" },
  { id: "guide", label: "분석·가이드", icon: BookOpen, match: (a: Advisory) => a.kind === "guide" },
  { id: "ransom", label: "랜섬웨어", icon: AlertTriangle, match: (a: Advisory) => a.ransomware },
] as const

const ADV_KIND: Record<Advisory["kind"], string> = {
  notice: "보안 공지",
  guide: "분석·가이드",
  vuln: "국내 CVE",
  kev: "실제 악용",
}

const advKind = (a: Advisory) => (a.kind === "notice" && /업데이트|패치|취약점/.test(a.title) ? "패치 권고" : ADV_KIND[a.kind])

function Advisories({ q }: { q: string }) {
  const { data, failed, retry } = useFile<TrendFile<Advisory>>("advisories")
  const today = todayKST()
  const picked = useParam("t", TOPICS.map((t) => t.id))
  const [filter, setFilter] = useParam("f", ADV_FILTERS.map((f) => f.id))
  const found = (data?.items ?? []).filter((a) => has(q, a.title, a.action, a.publisher, a.cve, a.vendor, a.product))
  const active = ADV_FILTERS.find((f) => f.id === filter)
  const items = active ? found.filter(active.match) : found
  return (
    <Layout
      all={data?.items} items={items} picked={picked} failed={failed} ready={!!data} retry={retry} extraLabel="분류"
      extras={ADV_FILTERS.map((f) => ({
        id: f.id, label: f.label, icon: f.icon, count: count(found, f.match),
        on: filter === f.id, toggle: () => setFilter(filter === f.id ? null : f.id),
      }))}
      render={(list) => (
        <Days list={list}>
            {(a) => (
                <a href={a.url} target="_blank" rel="noreferrer" className={cn(ROW, "lg:grid-cols-[minmax(0,1fr)_auto]")}>
                  <span className="min-w-0">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className={cn(
                        "inline-flex h-6 items-center rounded-md px-2 text-xs font-extrabold",
                        a.ransomware ? "bg-red text-white" : a.kind === "kev" ? "bg-heat-2" : "bg-shade",
                      )}>{advKind(a)}</span>
                      {a.cve && <span className="font-mono text-sm font-bold text-alert">{a.cve}</span>}
                      {a.ransomware && <span className="text-xs font-extrabold text-alert">랜섬웨어 악용</span>}
                    </span>
                    <span className="mt-1.5 block text-[17px] leading-snug font-extrabold">{a.product ? productName(a) : a.title}<Out /></span>
                    {a.product && <span className="mt-0.5 block text-[15px] leading-snug text-soft">{vulnType(a)}</span>}
                  </span>
                  <span className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm font-semibold lg:flex-col lg:items-end lg:justify-center">
                    <span>{a.publisher}</span>
                    {a.dueDate && <span className={cn("font-bold", a.dueDate >= today ? "text-alert" : "text-soft")}>조치기한 {shortDay(a.dueDate)}</span>}
                  </span>
                </a>
            )}
        </Days>
      )}
    />
  )
}

function Projects({ q }: { q: string }) {
  const { data, failed, retry } = useFile<TrendFile<Project>>("projects")
  const picked = useParam("t", TOPICS.map((t) => t.id))
  const [only, setOnly] = useParam("f", ["fresh", "new", "hot"] as const)
  const fresh30 = shiftDay(todayKST(), -30)
  const fresh90 = shiftDay(todayKST(), -90)
  const found = (data?.items ?? []).filter((p) => has(q, p.id, p.summary, p.language))
  const isFresh = (p: Project) => p.createdAt >= fresh30
  const isNew = (p: Project) => p.createdAt >= fresh90
  const pace = (p: Project) => p.starsWeek ?? (p.stars * 7) / Math.max(7, (Date.now() - Date.parse(p.createdAt)) / 864e5)
  const isHot = (p: Project) => pace(p) >= 200
  const items = found
    .filter((p) => !only || (only === "fresh" ? isFresh(p) : only === "new" ? isNew(p) : isHot(p)))
    .sort((a, b) => (b.starsWeek ?? -1) - (a.starsWeek ?? -1) || b.createdAt.localeCompare(a.createdAt) || pace(b) - pace(a))
  return (
    <Layout
      all={data?.items} items={items} picked={picked} failed={failed} ready={!!data} retry={retry} extraLabel="고르기"
      extras={[
        { id: "fresh", label: "최근 30일", icon: Sparkles, count: count(found, isFresh), on: only === "fresh", toggle: () => setOnly(only === "fresh" ? null : "fresh") },
        { id: "new", label: "신규 90일", icon: Sprout, count: count(found, isNew), on: only === "new", toggle: () => setOnly(only === "new" ? null : "new") },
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
  { id: "recent", label: "최근 30일", icon: Sparkles },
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
                    {SIGNALS.filter((s) => (s.id === "award" || s.id === "discussed") && p.signals.includes(s.id)).map((s) => (
                      <span key={s.id} className={cn("inline-flex h-7 items-center gap-1 rounded-md px-2 text-[13px] font-bold", s.id === "award" ? "bg-heat-2" : "bg-shade")}>
                        <s.icon className="size-3.5" aria-hidden />{s.label}
                      </span>
                    ))}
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

/** 달 제목 아래 날짜별 묶음. 날짜는 왼쪽에 한 번만 쓴다 */
function Days<T extends { id: string; publishedAt: string }>({ list, children }: { list: T[]; children: (i: T) => React.ReactNode }) {
  return [...groupBy(list, (i) => i.publishedAt.slice(0, 7))].map(([m, inMonth]) => (
    <section key={m}>
      <Month month={m} />
      <div className="flex flex-col gap-2">
        {[...groupBy(inMonth, (i) => i.publishedAt.slice(0, 10))].map(([d, items]) => (
          <div key={d} className="rounded-xl bg-paper lg:flex">
            <h3 className="shrink-0 self-start px-5 pt-4 text-[15px] font-bold lg:sticky lg:top-0 lg:w-44">{dayLabel(d)}</h3>
            <ul className="min-w-0 flex-1 divide-y">{items.map((i) => <li key={i.id}>{children(i)}</li>)}</ul>
          </div>
        ))}
      </div>
    </section>
  ))
}

function Articles({ list }: { list: Opinion[] }) {
  return (
    <Days list={list}>
      {(o) => (
            <a href={o.url} target="_blank" rel="noreferrer" className={cn(ROW, "sm:grid-cols-[minmax(0,1fr)_auto]")}>
              <span className="min-w-0">
                <span className="block text-[17px] leading-snug font-extrabold">{o.titleKo ?? o.title}<Out /></span>
                {o.titleKo && <span lang="en" className="mt-1 block text-[15px] leading-snug text-soft">{o.title}</span>}
              </span>
              <span className="flex items-center gap-x-4 text-[15px] font-semibold sm:justify-end">
                <span className="hidden text-soft xl:inline">{topic(o.topic).label}</span>
                <span className="truncate sm:max-w-60" title={o.author ?? undefined}>{[o.author?.replace(/, .*/, " 외"), o.publisher].filter((x, i, all) => x && all.indexOf(x) === i).join(", ")}</span>
              </span>
            </a>
      )}
    </Days>
  )
}

const REGIONS = [{ id: "kr", label: "국내", icon: MapPin }, { id: "global", label: "해외", icon: Globe2 }] as const

function Opinions({ q }: { q: string }) {
  const { data, failed, retry } = useFile<TrendFile<Opinion>>("opinions")
  const picked = useParam("t", TOPICS.map((t) => t.id))
  const [region, setRegion] = useParam("f", ["kr", "global"] as const)
  const items = data?.items ?? []
  const found = items.filter((o) => has(q, o.title, o.titleKo, o.author, o.publisher))
  return (
    <Layout
      all={items} items={found.filter((o) => !region || o.region === region)} picked={picked} failed={failed} ready={!!data} retry={retry} extraLabel="지역"
      extras={REGIONS.map((r) => ({ ...r, count: count(found, (o) => o.region === r.id), on: region === r.id, toggle: () => setRegion(region === r.id ? null : r.id) }))}
      render={(list) => <Articles list={list} />}
    />
  )
}

const JOB_FILTERS = [
  { id: "jumpit", label: "점핏", icon: BriefcaseBusiness, match: (p: JobPosting) => p.source === "점핏" },
  { id: "linkareer", label: "링커리어", icon: Building2, match: (p: JobPosting) => p.source === "링커리어" },
  { id: "rallit", label: "랠릿", icon: Sparkles, match: (p: JobPosting) => p.source === "랠릿" },
  { id: "newcomer", label: "신입·인턴", icon: UserPlus, match: (p: JobPosting) => p.experience === "newcomer" || p.experience === "any" },
  { id: "experienced", label: "경력", icon: UserCheck, match: (p: JobPosting) => p.experience === "experienced" },
] as const

function Jobs({ q }: { q: string }) {
  const { data, failed, retry } = useFile<JobsFile>("jobs")
  const picked = useParam("t", TOPICS.map((t) => t.id))
  const [filter, setFilter] = useParam("f", ["kr", "global", ...JOB_FILTERS.map((f) => f.id)] as const)
  const postings = data?.postings ?? []
  const found = postings.filter((p) => has(q, p.title, p.company, p.source, p.career, p.location, p.skills))
  const activeJob = JOB_FILTERS.find((f) => f.id === filter)
  const regionFilter = filter === "kr" || filter === "global" ? filter : null
  const charts = (data?.series ?? []).filter((s) => (!regionFilter || s.region === regionFilter) && has(q, s.label, s.source.publisher))
  const articles = (data?.items ?? []).filter((o) => (!regionFilter || o.region === regionFilter) && has(q, o.title, o.titleKo, o.author, o.publisher))
  const items = activeJob ? found.filter(activeJob.match) : found

  return (
    <Layout
      all={postings}
      items={items}
      picked={picked}
      failed={failed}
      ready={!!data}
      retry={retry}
      extraLabel="2026 월별 추이 · 공고"
      extras={[
        { id: "kr", label: "국내 추이", icon: MapPin, count: (data?.series ?? []).filter((s) => s.region === "kr").length, on: filter === "kr", toggle: () => setFilter(filter === "kr" ? null : "kr") },
        { id: "global", label: "해외 추이", icon: Globe2, count: (data?.series ?? []).filter((s) => s.region === "global").length, on: filter === "global", toggle: () => setFilter(filter === "global" ? null : "global") },
        ...JOB_FILTERS.map((f) => ({
          id: f.id, label: f.label, icon: f.icon, count: count(found, f.match),
          on: filter === f.id, toggle: () => setFilter(filter === f.id ? null : f.id),
        })),
      ]}
      before={
        !activeJob && !picked[0] && charts.length > 0 && (
          <section className="flex flex-col gap-4">
            <h2 className="text-2xl font-black tracking-tight"><span className="mr-1.5 text-base font-bold text-soft">2026</span>월별 보안·IT 채용 추이</h2>
            {data?.occupation && regionFilter !== "global" && (
              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-xl bg-paper px-5 py-3.5 text-[15px]">
                <a href={data.occupation.sourceUrl} target="_blank" rel="noreferrer" className="inline-flex items-center font-extrabold hover:underline">
                  {data.occupation.label}
                  <span className="ml-2 text-sm font-semibold text-soft">{data.occupation.period} · KOSIS</span>
                  <Out />
                </a>
                <span className="font-semibold">구인 <b className="font-extrabold">{data.occupation.openings.toLocaleString("ko-KR")}명</b></span>
                <span className="font-semibold">채용 <b className="font-extrabold">{data.occupation.hired.toLocaleString("ko-KR")}명</b></span>
                <span className="font-semibold">미충원 <b className="font-extrabold text-alert">{data.occupation.unfilled.toLocaleString("ko-KR")}명</b></span>
                <span className="font-semibold">채용계획 <b className="font-extrabold">{data.occupation.planned.toLocaleString("ko-KR")}명</b></span>
              </div>
            )}
            <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
              {charts.map((s) => <Chart key={s.id} series={s} />)}
            </div>
          </section>
        )
      }
      render={(list) => (
        <section className="flex flex-col gap-3">
          <h2 className="text-2xl font-black tracking-tight">진행 중인 국내 보안 공고<span className="ml-2 text-base font-bold text-soft">{list.length}건</span></h2>
          <ul className={LIST}>
            {list.map((p) => (
              <li key={p.id}>
                <a href={p.url} target="_blank" rel="noreferrer" className={cn(ROW, "lg:grid-cols-[minmax(0,1fr)_auto]")}>
                  <span className="min-w-0">
                    <span className="block text-[17px] leading-snug font-extrabold">
                      <span className="mr-2 text-[15px] font-bold text-soft">{p.company}</span>
                      {p.title}
                      <Out />
                    </span>
                    {p.skills.length > 0 && (
                      <span className="mt-1.5 flex flex-wrap gap-1.5">
                        {p.skills.map((s) => <span key={s} className="rounded-md bg-shade px-2 py-0.5 text-xs font-semibold text-soft">{s}</span>)}
                      </span>
                    )}
                  </span>
                  <span className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm font-semibold lg:justify-end">
                    <span>{p.career}</span>
                    {p.location && <span className="text-soft">{p.location}</span>}
                    <span className="text-soft">{p.deadline ? `~${shortDate(p.deadline)}` : "상시"}</span>
                    <span className="inline-flex h-6 items-center rounded-md bg-shade px-2 text-xs font-bold">{p.source}</span>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
      after={!activeJob && !picked[0] && articles.length > 0 && <Articles list={articles} />}
    />
  )
}

export default function Trends({ page, q }: { page: Exclude<Page, "incidents">; q: string }) {
  const View = { advisories: Advisories, projects: Projects, papers: Papers, opinions: Opinions, jobs: Jobs }[page]
  return <View key={page} q={q} />
}
