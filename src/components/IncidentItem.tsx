import { Check, ChevronDown, ExternalLink, Share2 } from "lucide-react"
import { useState } from "react"
import type { Case } from "@/types"
import { affectedLabel } from "@/lib/calendar"
import { attack, category, STATUS } from "@/lib/meta"
import { severityOf, TAG } from "@/lib/severity"
import { cn } from "@/lib/utils"
import { Button } from "./ui/button"

export function IncidentItem({ incident: i, open, onToggle, onIncident }: {
  incident: Case; open: boolean; onToggle: () => void; onIncident: (i: Case) => void
}) {
  const c = category(i.category)
  const a = attack(i.attack)
  const level = severityOf(i.severity)
  return (
    <article id={`i-${i.id}`} className="border-b last:border-b-0">
      <h3>
        <button type="button" aria-expanded={open} onClick={onToggle} className="flex w-full items-start gap-3 px-4 py-3 text-left -outline-offset-3 hover:bg-shade">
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
        <div className="px-4 pb-4 sm:pl-17">
          {i.reasons.length > 0 && (
            <ul aria-label={`${level.label} 판단 근거`} className="mb-2 flex flex-wrap gap-1">
              {i.reasons.map((r) => <li key={r.label} title={r.text} className={cn("rounded-md px-2 py-0.5 text-sm font-bold", TAG[level.id])}>{r.label}</li>)}
            </ul>
          )}
          <p className="leading-relaxed">{i.summary}</p>
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm font-semibold text-soft">
            <span className="flex items-center gap-1.5"><c.icon className="size-4" aria-hidden />{c.label}</span>
            <span className="flex items-center gap-1.5"><a.icon className="size-4" aria-hidden />{a.label}</span>
            <span>{STATUS[i.status]}</span>
            {i.occurredAt && i.occurredAt !== i.date && <span>침해 {i.occurredAt.replaceAll("-", ".")}</span>}
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {i.sources.map((s) => (
              <Button key={s.url} variant="line" asChild className="h-10 px-3 text-sm"><a href={s.url} target="_blank" rel="noreferrer" title={s.title}>{s.publisher}<ExternalLink className="size-4" aria-hidden /></a></Button>
            ))}
            <ShareButton incident={i} />
          </div>
          {i.similar.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-1.5 text-sm">
              <span className="font-semibold text-soft">비슷한 사고</span>
              {i.similar.map((s) => <Button key={s.id} variant="shade" onClick={() => onIncident(s)} title={s.title} className="h-9 px-2.5 text-sm">{s.org}</Button>)}
            </div>
          )}
        </div>
      )}
    </article>
  )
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
    <Button variant="line" onClick={share} className="h-10 px-3 text-sm">
      {done ? <><Check className="size-4" />복사됨</> : <><Share2 className="size-4" />공유</>}
    </Button>
  )
}
