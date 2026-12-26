import {
  AlertTriangle, BookOpen, BriefcaseBusiness, Building2, ChevronDown, ExternalLink, Flame, Globe2, GraduationCap,
  LayoutGrid, MapPin, MessagesSquare, Quote, ShieldAlert, Sparkles, Sprout, Star, Trophy, UserCheck, UserPlus,
  type LucideIcon,
} from "lucide-react"
import { createContext, useContext, useEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { Chart, format } from "@/components/Chart"
import { FilterItem } from "@/components/Filters"
import { FilterSheet } from "@/components/FilterSheet"
import { Segments } from "@/components/ui/segments"
import { productName, vulnType } from "@/lib/vuln"
import { Button } from "@/components/ui/button"
import { dayLabel, groupBy, shiftDay, shortDay, todayKST } from "@/lib/calendar"
import { load } from "@/lib/data"
import { TOPICS, topic } from "@/lib/topics"
import { usePhone } from "@/lib/usePhone"
import { cn } from "@/lib/utils"
import type { Advisory, JobPosting, JobsFile, Opinion, Paper, Project, Topic, TrendFile } from "@/types"
import type { TrendPage } from "@/lib/usePage"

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

/** 휴대폰의 필터 버튼이 들어갈 위쪽 자리 */
const FilterSlot = createContext<HTMLElement | null>(null)

/** 왼쪽 줄에 주제와 그 화면만의 버튼, 오른쪽에 내용 */
function Layout<T extends { topic: Topic }>({ all = [], items, picked, extras, extraLabel, render, failed, ready, retry, before, topics: withTopics = true }: {
  /** all: 거르기 전 전체. 여기 없는 주제는 버튼을 내지 않는다. items: 주제를 빼고 거른 결과 */
  all?: T[]; items: T[]; picked: ReturnType<typeof useParam<Topic>>; extras: Extra[]; extraLabel: string
  render: (items: T[]) => React.ReactNode; failed: boolean; ready: boolean; retry: () => void; before?: React.ReactNode; topics?: boolean
}) {
  const [now, setTopic] = picked
  const slot = useContext(FilterSlot)
  const topics = TOPICS.filter((t) => withTopics && (now === t.id || all.some((i) => i.topic === t.id)))
  const shown = now ? items.filter((i) => i.topic === now) : items
  if (failed)
    return (
      <main className="grid flex-1 place-content-center justify-items-center gap-3">
        <p className="font-semibold">목록을 불러오지 못했습니다</p>
        <Button variant="solid" onClick={retry}>다시 불러오기</Button>
      </main>
    )
  const groups = [
    { label: "주제", items: topics.length > 2 ? topics.map((t) => ({ ...t, count: count(items, (i) => i.topic === t.id), on: now === t.id, toggle: () => setTopic(now === t.id ? null : t.id) })) : [] },
    { label: extraLabel, items: extras },
  ].filter((g) => g.items.length)
  return (
    <div className="grid flex-1 grid-cols-[minmax(0,1fr)] content-start gap-4 xl:grid-cols-[164px_minmax(0,1fr)] xl:gap-x-6 2xl:gap-x-12">
      {slot && groups.length > 0 && createPortal(<FilterSheet groups={groups} total={shown.length} onReset={() => { setTopic(null); extras.find((e) => e.on)?.toggle() }} />, slot)}
      <div className="flex flex-col gap-2 max-sm:hidden xl:sticky xl:top-6 xl:gap-4 xl:self-start">
        {topics.length > 2 && <div role="group" aria-label="주제" className="-mx-3 flex gap-1 overflow-x-auto px-3 [scrollbar-width:none] sm:mx-0 sm:px-0 md:grid md:grid-cols-10 xl:flex xl:flex-col xl:gap-0.5">
          <FilterItem icon={LayoutGrid} label="전체" count={items.length} on={!now} onClick={() => setTopic(null)} />
          {topics.map((t) => <FilterItem key={t.id} icon={t.icon} label={t.label} count={count(items, (i) => i.topic === t.id)} on={now === t.id} onClick={() => setTopic(now === t.id ? null : t.id)} />)}
        </div>}
        <div role="group" aria-label={extraLabel} className="-mx-3 flex gap-1 overflow-x-auto px-3 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0 xl:flex-col xl:flex-nowrap xl:gap-0.5 xl:not-first:border-t xl:not-first:pt-4">
          {extras.map((e) => <FilterItem key={e.id} row icon={e.icon} label={e.label} count={e.count} on={e.on} onClick={e.toggle} />)}
        </div>
      </div>
      <main className="flex max-w-6xl min-w-0 flex-col gap-8">
        {before}
        {!ready && <div aria-busy aria-label="불러오는 중" className="flex animate-pulse flex-col gap-2 motion-reduce:animate-none">{Array.from({ length: 7 }, (_, i) => <span key={i} className="h-20 rounded-xl bg-paper" />)}</div>}
        {ready && (shown.length ? render(shown) : <p className="grid min-h-60 place-content-center rounded-xl bg-paper font-semibold text-soft">맞는 항목 없음</p>)}
      </main>
    </div>
  )
}

const ROW = "group grid gap-x-6 gap-y-2 rounded-xl px-5 py-4 max-sm:px-0 max-sm:py-5 -outline-offset-3 hover:bg-shade"
const LIST = "flex flex-col divide-y rounded-xl bg-paper max-sm:bg-transparent"
const Out = () => <ExternalLink className="ml-1.5 inline size-4 shrink-0 align-[-2px] text-soft" aria-hidden />
/** 바깥 링크 제목. 아이콘이 혼자 다음 줄로 떨어지지 않게 마지막 낱말에 묶는다. 휴대폰에서는 아이콘을 뺀다 */
function Title({ children: text }: { children: string }) {
  const at = text.lastIndexOf(" ") + 1
  return <>{text.slice(0, at)}<span className={cn(text.length - at < 16 && "whitespace-nowrap")}>{text.slice(at)}<span className="max-sm:hidden"><Out /></span></span></>
}
/** "0-day" 같은 말이 줄 끝에서 갈라지지 않게 한다 */
const glue = (text: string) => text.replace(/(\d|\b[a-z])-(?=[a-z])/gi, "$1-\u2060")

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

/** 같은 날 같은 제품에 나온 공지를 한 줄로 */
const byProduct = (list: Advisory[]) =>
  [...groupBy(list, (a) => (a.product ? `${a.publishedAt} ${productName(a)}` : a.id)).values()].map((group) => ({ ...group[0], group }))

function ProductRow({ of: group, today }: { of: Advisory[]; today: string }) {
  // 가장 먼저 닥치는 기한
  const due = group.flatMap((a) => a.dueDate ?? []).sort()
  const soon = due.find((d) => d >= today) ?? due[0]
  return (
    <details className="group/p">
      <summary className="flex cursor-pointer list-none items-center gap-3 rounded-xl px-5 py-4 -outline-offset-3 hover:bg-shade max-sm:px-0 max-sm:py-5 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1 text-[17px] leading-snug font-extrabold text-pretty">{productName(group[0])}<span className="ml-2 text-[15px] font-bold whitespace-nowrap text-soft">{group.length}건</span></span>
        {soon && <span className={cn("shrink-0 text-sm font-bold", soon >= today ? "text-alert" : "text-soft")}>{shortDay(soon)}까지</span>}
        <ChevronDown className="size-5 shrink-0 text-soft transition-transform group-open/p:rotate-180" aria-hidden />
      </summary>
      <ul className="px-5 pb-3 max-sm:px-0">
        {group.map((a) => (
          <li key={a.id}>
            <a href={a.url} target="_blank" rel="noreferrer" className="flex min-h-11 items-center gap-3 rounded-lg py-1.5 text-[15px] leading-snug hover:bg-shade">
              <span className="min-w-0 flex-1">{vulnType(a)}<span className="block text-[13px] text-soft">{a.cve}</span></span>
              {a.dueDate !== soon && a.dueDate && <span className="shrink-0 text-sm font-semibold text-soft">{shortDay(a.dueDate)}까지</span>}
              <ExternalLink className="size-4 shrink-0 text-soft" aria-hidden />
            </a>
          </li>
        ))}
      </ul>
    </details>
  )
}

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
        <Days list={byProduct(list)}>
            {(a) => a.group.length > 1 ? <ProductRow of={a.group} today={today} /> : (
                <a href={a.url} target="_blank" rel="noreferrer" className={cn(ROW, "max-sm:grid-cols-[minmax(0,1fr)_auto] lg:grid-cols-[minmax(0,1fr)_auto]")}>
                  <span className="min-w-0">
                    <span className="flex flex-wrap items-center gap-2 max-sm:hidden">
                      <span className={cn(
                        "inline-flex h-6 items-center rounded-md px-2 text-xs font-extrabold",
                        a.ransomware ? "bg-red text-white" : a.kind === "kev" ? "bg-heat-2" : "bg-shade",
                      )}>{advKind(a)}</span>
                      {a.cve && <span className="font-mono text-sm font-bold text-alert max-sm:hidden">{a.cve}</span>}
                      {a.ransomware && <span className="text-xs font-extrabold text-alert">랜섬웨어 악용</span>}
                    </span>
                    <span className="block text-[17px] leading-snug font-extrabold text-pretty sm:mt-1.5"><Title>{a.product ? productName(a) : a.title}</Title></span>
                    {a.product && <span className="mt-0.5 block text-[15px] leading-snug text-soft">{vulnType(a)}</span>}
                  </span>
                  {a.dueDate && <span className={cn("pt-0.5 text-sm font-bold sm:hidden", a.dueDate >= today ? "text-alert" : "text-soft")}>{shortDay(a.dueDate)}까지</span>}
                  <span className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm font-semibold max-sm:hidden lg:flex-col lg:items-end lg:justify-center">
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
                <a href={p.url} target="_blank" rel="noreferrer" className={cn(ROW, "grid-cols-[minmax(0,1fr)_auto] max-sm:gap-x-4")}>
                  <span className="min-w-0">
                    <span className="block text-lg leading-snug font-extrabold tracking-tight"><span className="mr-1.5 text-[15px] font-semibold text-soft max-sm:hidden">{owner}</span><Title>{name}</Title></span>
                    <span className="mt-0.5 block text-[15px] leading-relaxed text-pretty max-sm:mt-1 max-sm:line-clamp-2">{glue(p.summary)}</span>
                  </span>
                  <span className="flex items-center gap-x-5 text-[15px] max-sm:items-start sm:justify-end">
                    <span className="font-medium text-soft max-sm:hidden sm:w-24 sm:text-right">{p.language}</span>
                    <time dateTime={p.createdAt} className="font-medium text-soft max-sm:hidden sm:w-20 sm:text-right">{shortDate(p.createdAt)}</time>
                    <span className="flex items-center justify-end gap-1.5 text-lg font-extrabold max-sm:text-[15px] sm:w-24"><Star className="size-4 text-soft" aria-label="별" />{compact(p.stars)}</span>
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
                    <span className="block text-[17px] leading-snug font-extrabold text-pretty"><Title>{glue(p.summary)}</Title></span>
                    <span lang="en" className="mt-1.5 block text-[15px] leading-snug text-soft max-sm:hidden">{p.title}</span>
                  </span>
                  <span className="flex flex-wrap items-center gap-2 text-sm font-semibold empty:hidden lg:justify-end">
                    {p.venue && <span className="text-soft max-sm:hidden">{p.venue}</span>}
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
      <div className="max-sm:hidden"><Month month={m} /></div>
      <div className="flex flex-col gap-2">
        {[...groupBy(inMonth, (i) => i.publishedAt.slice(0, 10))].map(([d, items]) => (
          <div key={d} className="rounded-xl bg-paper max-sm:bg-transparent lg:flex">
            <h3 className="shrink-0 self-start px-5 pt-4 text-[15px] font-bold max-sm:px-0 max-sm:text-soft lg:sticky lg:top-0 lg:w-44">{dayLabel(d)}</h3>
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
                <span className="block text-[17px] leading-snug font-extrabold text-pretty"><Title>{o.titleKo ?? o.title}</Title></span>
                {o.titleKo && <span lang="en" className="mt-1 block text-[15px] leading-snug text-soft max-sm:hidden">{o.title}</span>}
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

const JOB_TABS = [{ id: "trend", label: "추이" }, { id: "posts", label: "공고" }, { id: "news", label: "기사" }] as const
type JobTab = (typeof JOB_TABS)[number]["id"]

/** 휴대폰: 그래프는 하나만 크게, 나머지는 이름과 최근 값만. 누르면 위 그래프가 바뀐다 */
function ChartPicker({ charts }: { charts: JobsFile["series"] }) {
  const [id, setId] = useState<string | null>(null)
  const top = useRef<HTMLDivElement>(null)
  const now = charts.find((s) => s.id === id) ?? charts[0]
  return (
    <div ref={top} className="scroll-mt-5">
      <Chart key={now.id} series={now} />
      <ul className="mt-3 divide-y">
        {charts.filter((s) => s !== now).map((s) => (
          <li key={s.id}>
            <button type="button" onClick={() => { setId(s.id); top.current?.scrollIntoView({ block: "start" }) }} className="flex min-h-14 w-full items-center gap-4 py-3 text-left">
              <span className="min-w-0 flex-1 text-[15px] leading-snug font-semibold text-balance">{s.label}</span>
              <span className="shrink-0 text-lg font-extrabold tracking-tight">{format(s.points.at(-1)!.value)}<span className="ml-0.5 text-sm">{s.unit}</span></span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

function Jobs({ q }: { q: string }) {
  const phone = usePhone()
  const { data, failed, retry } = useFile<JobsFile>("jobs")
  const picked = useParam("t", TOPICS.map((t) => t.id))
  const [filter, setFilter] = useParam("f", ["kr", "global", ...JOB_FILTERS.map((f) => f.id)] as const)
  const [picked2, setTab] = useParam("tab", JOB_TABS.map((t) => t.id))
  const activeJob = JOB_FILTERS.find((f) => f.id === filter)
  const tab: JobTab = picked2 ?? (activeJob || picked[0] ? "posts" : "trend")
  const go = (next: JobTab) => { setTab(next); setFilter(null); picked[1](null) }

  const found = (data?.postings ?? []).filter((p) => has(q, p.title, p.company, p.source, p.career, p.location, p.skills))
  const region = filter === "kr" || filter === "global" ? filter : null
  const series = (data?.series ?? []).filter((s) => has(q, s.label, s.source.publisher))
  const news = (data?.items ?? []).filter((o) => has(q, o.title, o.titleKo, o.author, o.publisher))
  const inRegion = <T extends { region: string }>(list: T[]) => list.filter((x) => !region || x.region === region)
  const regions = (list: { region: string }[]) => REGIONS.map((r) => ({ ...r, count: count(list, (x) => x.region === r.id), on: filter === r.id, toggle: () => setFilter(filter === r.id ? null : r.id) }))
  const common = { picked, failed, ready: !!data, retry, before: <Segments label="채용" value={tab} items={[...JOB_TABS]} onChange={go} /> }

  if (tab === "trend")
    return (
      <Layout
        {...common} topics={false} items={inRegion(series).map((s) => ({ ...s, topic: "other" as const }))} extraLabel="지역" extras={regions(series)}
        render={(charts) => (
          <div className="flex flex-col gap-4">
            {phone && <ChartPicker charts={charts} />}
            {data?.occupation && region !== "global" && !q && <Occupation of={data.occupation} />}
            {!phone && <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">{charts.map((s) => <Chart key={s.id} series={s} />)}</div>}
          </div>
        )}
      />
    )
  if (tab === "news")
    return <Layout {...common} topics={false} items={inRegion(news)} extraLabel="지역" extras={regions(news)} render={(list) => <Articles list={list} />} />
  return (
    <Layout
      {...common}
      all={data?.postings}
      items={activeJob ? found.filter(activeJob.match) : found}
      extraLabel="공고"
      extras={JOB_FILTERS.map((f) => ({ ...f, count: count(found, f.match), on: filter === f.id, toggle: () => setFilter(filter === f.id ? null : f.id) }))}
      render={(list) => (
          <ul className={LIST}>
            {list.map((p) => (
              <li key={p.id}>
                <a href={p.url} target="_blank" rel="noreferrer" className={cn(ROW, "lg:grid-cols-[minmax(0,1fr)_auto]")}>
                  <span className="min-w-0">
                    <span className="block text-[17px] leading-snug font-extrabold">
                      <span className="mr-2 text-[15px] font-bold text-soft max-sm:hidden">{p.company}</span>
                      <Title>{p.title}</Title>
                    </span>
                    {p.skills.length > 0 && (
                      <span className="mt-1.5 flex flex-wrap gap-1.5 max-sm:hidden">
                        {p.skills.map((s) => <span key={s} className="rounded-md bg-shade px-2 py-0.5 text-xs font-semibold text-soft">{s}</span>)}
                      </span>
                    )}
                  </span>
                  <span className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm font-semibold lg:justify-end">
                    <span className="font-bold sm:hidden">{p.company}</span>
                    <span className="max-sm:text-soft">{p.career}</span>
                    {p.location && <span className="text-soft">{p.location}</span>}
                    <span className="text-soft max-sm:hidden">{p.deadline ? `~${shortDate(p.deadline)}` : "상시"}</span>
                    <span className="inline-flex h-6 items-center rounded-md bg-shade px-2 text-xs font-bold max-sm:hidden">{p.source}</span>
                  </span>
                </a>
              </li>
            ))}
          </ul>
      )}
    />
  )
}

/** 직종 하나의 반기 통계 */
function Occupation({ of: o }: { of: NonNullable<JobsFile["occupation"]> }) {
  const cells = [["구인", o.openings], ["채용", o.hired], ["미충원", o.unfilled], ["채용계획", o.planned]] as const
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4 rounded-xl bg-paper p-5">
      <a href={o.sourceUrl} target="_blank" rel="noreferrer" title="KOSIS" className="hover:underline">
        <span className="block font-extrabold"><Title>{o.label.replace(/ \(.*\)$/, "")}</Title></span>
        <span className="text-sm font-semibold text-soft">{o.period}</span>
      </a>
      <dl className="grid grid-cols-4 gap-x-6 max-sm:w-full max-sm:grid-cols-2 max-sm:gap-y-4 sm:gap-x-10">
        {cells.map(([k, v]) => <div key={k} className={cn((k === "채용" || k === "채용계획") && "max-sm:hidden")}><dt className="text-sm font-semibold text-soft">{k}</dt><dd className={cn("text-xl font-extrabold tracking-tight", k === "미충원" && "text-alert")}>{v.toLocaleString("ko-KR")}<span className="ml-0.5 text-sm">명</span></dd></div>)}
      </dl>
    </div>
  )
}

export default function Trends({ page, q, filterSlot }: { page: TrendPage; q: string; filterSlot: HTMLElement | null }) {
  const View = { advisories: Advisories, projects: Projects, papers: Papers, opinions: Opinions, jobs: Jobs }[page]
  return <FilterSlot value={filterSlot}><View key={page} q={q} /></FilterSlot>
}
