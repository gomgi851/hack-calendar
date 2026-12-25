import { BellRing, Check, ChevronDown, ChevronRight, ExternalLink, Share2, ShieldCheck, type LucideIcon } from "lucide-react"
import { useState } from "react"
import type { Case } from "@/types"
import { affectedLabel, shortDay } from "@/lib/calendar"
import { attack, category, STATUS } from "@/lib/meta"
import { severityOf, TAG } from "@/lib/severity"
import { cn } from "@/lib/utils"

export function IncidentItem({ incident: i, wide, open, onToggle, onIncident }: {
  incident: Case
  /** 넓은 화면에서 분야와 공격 유형을 열로 보인다 */
  wide?: boolean
  open: boolean; onToggle: () => void; onIncident: (i: Case) => void
}) {
  const level = severityOf(i.severity)
  const playbook = i.playbooks[0]
  return (
    <article id={`i-${i.id}`} className="border-b last:border-b-0">
      <h3>
        <button type="button" aria-expanded={open} onClick={onToggle} className="flex w-full items-start gap-3 px-5 py-4 text-left -outline-offset-3 hover:bg-shade">
          <span className={cn("mt-0.5 flex w-10 shrink-0 flex-col items-center gap-0.5 rounded-md py-1 text-xs font-bold", TAG[level.id])}><level.icon className="size-[18px]" aria-hidden />{level.label}</span>
          <span className="min-w-0 flex-1">
            <span className="flex items-baseline justify-between gap-2">
              <span className="text-lg leading-tight font-extrabold tracking-tight">{i.org}</span>
              {i.affected && <span className={cn("shrink-0 text-lg leading-tight font-extrabold tracking-tight", wide && "lg:hidden")}>{affectedLabel(i.affected)}</span>}
            </span>
            <span className="mt-0.5 block text-[15px] leading-snug">{i.title}</span>
          </span>
          {wide && (
            <span className="mt-0.5 hidden shrink-0 items-center text-[15px] font-medium lg:flex">
              {[category(i.category), attack(i.attack)].map((m) => <span key={m.label} className="flex w-32 items-center gap-2"><m.icon className="size-4 text-soft" aria-hidden />{m.label}</span>)}
              <span className="w-28 text-right text-lg leading-tight font-extrabold tracking-tight">{i.affected && affectedLabel(i.affected)}</span>
            </span>
          )}
          <ChevronDown className={cn("mt-1 size-5 shrink-0 text-soft transition-transform", open && "rotate-180")} aria-hidden />
        </button>
      </h3>
      {open && (
        <div className="px-5 pb-5">
          <p className="leading-relaxed">{i.summary}</p>
          <div className="mt-4 flex flex-wrap items-center gap-1.5">
            {[category(i.category), attack(i.attack)].map((m) => <span key={m.label} className={CHIP}><m.icon className="size-4 text-soft" aria-hidden />{m.label}</span>)}
            <span className={CHIP}>{STATUS[i.status]}</span>
            {i.occurredAt && i.occurredAt !== i.date && <span className={CHIP}>{occurred(i)} 침해</span>}
          </div>

          {i.reasons.length > 0 && (
            <Block title={`${level.label} 판단`}>
              <ul className="flex flex-col gap-1.5">
                {i.reasons.map((r) => <li key={r.label} title={r.text} className="flex items-center gap-2 font-semibold"><Check className="size-4 shrink-0 text-alert" aria-hidden />{r.label}</li>)}
              </ul>
            </Block>
          )}

          <Block title="출처">
            <ul className="-mx-2">
              {i.sources.map((s) => (
                <li key={s.url}>
                  <a href={s.url} target="_blank" rel="noreferrer" title={s.title} className={ROW}>
                    <span className="shrink-0 font-bold">{s.publisher}</span>
                    <span className="min-w-0 flex-1 truncate text-soft">{s.title}</span>
                    <ExternalLink className="size-4 shrink-0 text-soft" aria-hidden />
                  </a>
                </li>
              ))}
            </ul>
          </Block>

          {i.similar.length > 0 && (
            <Block title="비슷한 사고">
              <div className="flex flex-wrap gap-1.5">
                {i.similar.map((s) => (
                  <button key={s.id} type="button" onClick={() => onIncident(s)} title={[s.title, i.similarWhy[s.id]].filter(Boolean).join(", ")} className={cn(CHIP, "h-9 hover:brightness-95 dark:hover:brightness-125")}>
                    {s.org}<ChevronRight className="-mr-1 size-4 text-soft" aria-hidden />
                  </button>
                ))}
              </div>
            </Block>
          )}

          <div className="mt-5 flex flex-col gap-1.5">
            {playbook && (
              <Fold icon={ShieldCheck} title="대응 방법">
                <p className="font-bold">{playbook.title}</p>
                <p className="mt-0.5 text-sm font-semibold text-alert">{playbook.report}</p>
                <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-[15px] leading-snug marker:text-soft">
                  {playbook.steps.map((step) => <li key={step}>{step}</li>)}
                </ol>
              </Fold>
            )}
            {i.advisories.length > 0 && (
              <Fold icon={BellRing} title="관련 공지" count={i.advisories.length}>
                <ul className="-mx-2">
                  {i.advisories.map((a) => (
                    <li key={a.id}>
                      <a href={a.url} target="_blank" rel="noreferrer" className={cn(ROW, "items-start")}>
                        <span className="flex-1 leading-snug font-semibold">{a.title}<span className="mt-0.5 block text-sm font-normal text-soft">{a.publisher} {shortDay(a.publishedAt)}</span></span>
                        <ExternalLink className="mt-0.5 size-4 shrink-0 text-soft" aria-hidden />
                      </a>
                    </li>
                  ))}
                </ul>
              </Fold>
            )}
            <ShareButton incident={i} />
          </div>
        </div>
      )}
    </article>
  )
}

const CHIP = "inline-flex h-8 items-center gap-1.5 rounded-md bg-shade px-2.5 text-sm font-semibold whitespace-nowrap"
const ROW = "flex items-center gap-2 rounded-lg px-2 py-2 text-[15px] hover:bg-shade"
const BAR = "flex h-11 w-full items-center gap-2 rounded-lg bg-shade px-3 text-[15px] font-semibold hover:brightness-95 dark:hover:brightness-125"

/** 해가 다르면 연도까지 */
const occurred = (i: Case) => `${i.occurredAt!.slice(0, 4) === i.date.slice(0, 4) ? "" : `${i.occurredAt!.slice(0, 4)}년 `}${shortDay(i.occurredAt!)}`

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return <section className="mt-5"><h4 className="mb-2 text-sm font-bold text-soft">{title}</h4>{children}</section>
}

function Fold({ icon: Icon, title, count, children }: { icon: LucideIcon; title: string; count?: number; children: React.ReactNode }) {
  return (
    <details className="group">
      <summary className={cn(BAR, "cursor-pointer list-none [&::-webkit-details-marker]:hidden")}>
        <Icon className="size-[18px] text-soft" aria-hidden />{title}{count && <span className="text-soft">{count}</span>}
        <ChevronDown className="ml-auto size-5 text-soft transition-transform group-open:rotate-180" aria-hidden />
      </summary>
      <div className="px-3 pt-3 pb-2">{children}</div>
    </details>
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
    <button type="button" onClick={share} className={BAR}>
      {done ? <><Check className="size-[18px] text-alert" />복사됨</> : <><Share2 className="size-[18px] text-soft" />공유</>}
    </button>
  )
}
