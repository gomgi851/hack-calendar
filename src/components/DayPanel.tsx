import { Check, ChevronLeft, ChevronRight, ExternalLink, Newspaper, Share2, ShieldQuestion } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import type { Incident, NewsItem } from "@/types"
import { affectedLabel, dayLabel } from "@/lib/calendar"
import { attack, category, fill, STATUS } from "@/lib/meta"
import { severity, severityOf } from "@/lib/severity"
import { cn } from "@/lib/utils"
import { Button } from "./ui/button"

interface Props {
  date: string
  incidents: Incident[]
  news: NewsItem[]
  activeId: string | null
  prev: Incident | null
  next: Incident | null
  onIncident: (i: Incident) => void
}

export function DayPanel({ date, incidents, news, activeId, prev, next, onIncident }: Props) {
  const scroller = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = activeId ? document.getElementById(`i-${activeId}`) : null
    if (el && scroller.current) scroller.current.scrollTop = el.offsetTop - scroller.current.offsetTop
    else scroller.current?.scrollTo(0, 0)
  }, [activeId, date])

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center gap-1 border-b py-2 pr-2 pl-4">
        <h2 className="mr-auto text-xl font-extrabold tracking-tight">{dayLabel(date)}{incidents.length > 0 && <span className="ml-2 text-base font-bold text-soft">{incidents.length}건</span>}</h2>
        <Button size="icon" disabled={!prev} onClick={() => prev && onIncident(prev)} aria-label="이전 사고" title="이전 사고"><ChevronLeft className="size-6" /></Button>
        <Button size="icon" disabled={!next} onClick={() => next && onIncident(next)} aria-label="다음 사고" title="다음 사고"><ChevronRight className="size-6" /></Button>
      </div>
      <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        {incidents.map((i) => <Card key={i.id} incident={i} />)}
        {!incidents.length && (
          <div className="flex flex-col gap-2 p-4">
            <p className="pb-2 font-semibold text-soft">등록된 사고 없음</p>
            {prev && <Jump label="이전" incident={prev} onClick={() => onIncident(prev)} />}
            {next && <Jump label="다음" incident={next} onClick={() => onIncident(next)} />}
          </div>
        )}
        {news.length > 0 && (
          <section className="px-4 py-4">
            <h3 className="mb-1 flex items-center gap-1.5 font-bold"><Newspaper className="size-[18px]" aria-hidden />이날 뉴스</h3>
            <ul className="-mx-2">
              {news.map((n) => (
                <li key={n.id}>
                  <a href={n.url} target="_blank" rel="noreferrer" className="block rounded-lg px-2 py-2 leading-snug hover:bg-shade">
                    {n.title}<span className="mt-0.5 block text-sm text-soft">{n.publisher}</span>
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  )
}

function Jump({ label, incident: i, onClick }: { label: string; incident: Incident; onClick: () => void }) {
  const Icon = category(i.category).icon
  return (
    <button type="button" onClick={onClick} className="flex items-center gap-3 rounded-lg bg-shade p-2.5 text-left hover:brightness-95 dark:hover:brightness-125">
      <span className="grid size-9 shrink-0 place-items-center rounded-lg text-white" style={{ background: fill(i.category) }}><Icon className="size-5" aria-hidden /></span>
      <span className="min-w-0 flex-1"><b className="block truncate">{i.org}</b><span className="text-sm text-soft">{label}, {dayLabel(i.date)}</span></span>
    </button>
  )
}

function Card({ incident: i }: { incident: Incident }) {
  const c = category(i.category)
  const a = attack(i.attack)
  const level = severityOf(severity(i))
  return (
    <article id={`i-${i.id}`} className="border-b px-4 py-4">
      <div className="flex items-start gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-lg text-white" style={{ background: fill(i.category) }}><c.icon className="size-6" aria-label={c.label} /></span>
        <div className="min-w-0 flex-1">
          <h3 className="text-xl leading-tight font-extrabold tracking-tight">{i.org}</h3>
          <p className="mt-0.5 leading-snug font-medium">{i.title}</p>
        </div>
        <ShareButton incident={i} />
      </div>
      {i.affected && <p className="mt-3 text-[34px] leading-none font-extrabold tracking-tight">{affectedLabel(i.affected)}</p>}
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[15px] font-semibold">
        <span className={cn("flex items-center gap-1.5", level.id === "major" && "text-sun")}><level.icon className="size-[18px]" aria-hidden />{level.label}</span>
        <span className="flex items-center gap-1.5"><a.icon className="size-[18px]" aria-hidden />{a.label}</span>
        <span className={cn("flex items-center gap-1.5", i.status !== "confirmed" && "text-soft")}>
          {i.status === "confirmed" ? <Check className="size-[18px]" aria-hidden /> : <ShieldQuestion className="size-[18px]" aria-hidden />}{STATUS[i.status]}
        </span>
        {i.occurredAt && i.occurredAt !== i.date && <span className="text-soft">침해 {i.occurredAt.replaceAll("-", ".")}</span>}
      </div>
      <p className="mt-3 leading-relaxed">{i.summary}</p>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {i.sources.map((s) => (
          <Button key={s.url} variant="line" asChild className="h-10 px-3 text-sm"><a href={s.url} target="_blank" rel="noreferrer" title={s.title}>{s.publisher}<ExternalLink className="size-4" aria-hidden /></a></Button>
        ))}
      </div>
    </article>
  )
}

function ShareButton({ incident: i }: { incident: Incident }) {
  const [done, setDone] = useState(false)
  const share = async () => {
    const url = `${location.origin}${location.pathname}?id=${i.id}`
    try {
      if (navigator.share && matchMedia("(pointer: coarse)").matches) await navigator.share({ title: `${i.org} ${i.title}`, url })
      else {
        await navigator.clipboard.writeText(url)
        setDone(true)
        setTimeout(() => setDone(false), 1600)
      }
    } catch { /* 공유 취소 */ }
  }
  return (
    <Button size={done ? "md" : "icon"} onClick={share} aria-label={done ? "링크 복사됨" : "공유"} title="공유" className="-mt-1 -mr-2">
      {done ? <><Check className="size-5" />복사됨</> : <Share2 className="size-5" />}
    </Button>
  )
}
