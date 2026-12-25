import { Check, ChevronDown, ExternalLink, Share2 } from "lucide-react"
import { useState } from "react"
import type { Case } from "@/types"
import { affectedLabel, shortDay } from "@/lib/calendar"
import { attack, category, STATUS } from "@/lib/meta"
import { severityOf, TAG } from "@/lib/severity"
import { cn } from "@/lib/utils"

export function IncidentItem({ incident: i, open, onToggle, onIncident }: {
  incident: Case; open: boolean; onToggle: () => void; onIncident: (i: Case) => void
}) {
  const level = severityOf(i.severity)
  const primaryPlaybook = i.playbooks[0]
  return (
    <article id={`i-${i.id}`} className="border-b last:border-b-0">
      <h3>
        <button type="button" aria-expanded={open} onClick={onToggle} className="flex w-full items-start gap-3 px-5 py-4 text-left -outline-offset-3 hover:bg-shade">
          <span className={cn("mt-0.5 flex w-10 shrink-0 flex-col items-center gap-0.5 rounded-md py-1 text-xs font-bold", TAG[level.id])}><level.icon className="size-[18px]" aria-hidden />{level.label}</span>
          <span className="min-w-0 flex-1">
            <span className="flex items-baseline justify-between gap-2">
              <span className="text-lg leading-tight font-extrabold tracking-tight">{i.org}</span>
              {i.affected && <span className="shrink-0 text-lg leading-tight font-extrabold tracking-tight">{affectedLabel(i.affected)}</span>}
            </span>
            <span className="mt-0.5 block text-[15px] leading-snug">{i.title}</span>
          </span>
          <ChevronDown className={cn("mt-1 size-5 shrink-0 text-soft transition-transform", open && "rotate-180")} aria-hidden />
        </button>
      </h3>
      {open && (
        <div className="px-5 pb-5">
          <p className="leading-relaxed">{i.summary}</p>
          <dl className="mt-3 grid grid-cols-[4.75rem_minmax(0,1fr)_2.75rem_minmax(0,1fr)] gap-y-2 border-t pt-3 text-[15px] leading-6">
            {i.vector && <Fact label="패턴" wide>{i.vector}</Fact>}
            {(i.reasons.length > 0 || i.facts.length > 0) && (
              <Fact label="판단" wide>
                {i.reasons.map((r) => (
                  <span key={r.label} className="block">
                    <span>{r.label}</span>
                    <span className="ml-1.5 text-sm font-normal text-soft">{r.text}</span>
                  </span>
                ))}
                {i.facts.length > 0 && (
                  <span className="mt-1 block text-sm font-medium text-soft">{i.facts.join(" · ")}</span>
                )}
              </Fact>
            )}
            <Fact label="분야">{category(i.category).label}</Fact>
            <Fact label="공격">{attack(i.attack).label}</Fact>
            <Fact label="상태">{STATUS[i.status]}</Fact>
            <Fact label="침해">{i.occurredAt ? shortDay(i.occurredAt) : "미상"}</Fact>
            {primaryPlaybook && (
              <Fact label="권고 대응" wide>
                <span className="block font-bold">{primaryPlaybook.title}</span>
                <span className="block text-sm font-semibold text-alert">{primaryPlaybook.report}</span>
                <ol className="mt-1 list-decimal space-y-0.5 pl-4 text-sm font-normal leading-snug">
                  {primaryPlaybook.steps.map((step) => <li key={step}>{step}</li>)}
                </ol>
              </Fact>
            )}
            {i.advisories.length > 0 && (
              <Fact label="최신 공지" wide>
                <span className="flex flex-col gap-1">
                  {i.advisories.map((a) => (
                    <a key={a.id} href={a.url} target="_blank" rel="noreferrer" className="group inline-flex flex-wrap items-baseline gap-x-1.5 text-sm leading-snug hover:underline">
                      <span className="font-bold text-soft">{a.publisher}</span>
                      <span className="font-semibold">{a.title}</span>
                      <span className="text-xs text-soft">{a.publishedAt.slice(2).replaceAll("-", ".")}</span>
                      <ExternalLink className="size-3 shrink-0 self-center text-soft" aria-hidden />
                    </a>
                  ))}
                </span>
              </Fact>
            )}
            <Fact label="출처" wide>
              {i.sources.map((s) => (
                <a key={s.url} href={s.url} target="_blank" rel="noreferrer" title={s.title} className={cn(LINK, "mr-4")}>{s.publisher}<ExternalLink className="size-3.5" aria-hidden /></a>
              ))}
              <ShareButton incident={i} />
            </Fact>
            {i.similar.length > 0 && (
              <Fact label="비슷한 사고" wide>
                {i.similar.map((s) => (
                  <button key={s.id} type="button" onClick={() => onIncident(s)} title={s.title} className={cn(LINK, "mr-4")}>
                    {s.org}
                    {i.similarWhy[s.id] && <span className="text-xs font-medium text-soft no-underline">({i.similarWhy[s.id]})</span>}
                  </button>
                ))}
              </Fact>
            )}
          </dl>
        </div>
      )}
    </article>
  )
}

const LINK = "inline-flex items-center gap-1 font-semibold underline decoration-line decoration-2 underline-offset-4 hover:decoration-ink"

function Fact({ label, wide, children }: { label: string; wide?: boolean; children: React.ReactNode }) {
  return <><dt className="text-soft">{label}</dt><dd className={cn("font-semibold", wide && "col-span-3")}>{children}</dd></>
}

function ShareButton({ incident: i }: { incident: Case }) {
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
    <button type="button" onClick={share} className={cn(LINK, "float-right")}>
      {done ? <><Check className="size-3.5" />복사됨</> : <><Share2 className="size-3.5" />공유</>}
    </button>
  )
}
