import type { Incident } from "@/types"
import { affectedLabel, groupBy, WEEKDAYS } from "@/lib/calendar"
import { attack, category, fill } from "@/lib/meta"
import { severity, severityOf } from "@/lib/severity"
import { cn } from "@/lib/utils"
import { Button } from "./ui/button"

export function ListView({ incidents, activeId, onIncident, onReset }: {
  incidents: Incident[]; activeId: string | null; onIncident: (i: Incident) => void; onReset: () => void
}) {
  if (!incidents.length)
    return (
      <div className="grid h-full min-h-60 place-content-center justify-items-center gap-3 rounded-xl bg-paper">
        <p className="font-semibold text-soft">맞는 사고 없음</p>
        <Button variant="solid" onClick={onReset}>전체 보기</Button>
      </div>
    )
  return (
    <div className="h-full rounded-xl bg-paper lg:overflow-y-auto">
      {[...groupBy(incidents, (i) => i.date.slice(0, 7))].map(([m, items]) => (
        <section key={m}>
          <h2 className="sticky top-0 z-10 flex justify-between border-b bg-paper px-4 py-2 text-lg font-extrabold">
            {Number(m.slice(0, 4))}년 {Number(m.slice(5))}월<span className="text-sm leading-7 text-soft">{items.length}건</span>
          </h2>
          <ul>
            {items.map((i) => {
              const Icon = category(i.category).icon
              const A = attack(i.attack)
              const S = severityOf(severity(i))
              return (
                <li key={i.id}>
                  <button type="button" onClick={() => onIncident(i)} className={cn("flex w-full items-center gap-3 px-4 py-2.5 text-left -outline-offset-2 hover:bg-shade", i.id === activeId && "bg-shade")}>
                    <span className="w-8 shrink-0 text-center leading-tight">
                      <b className="block text-lg">{Number(i.date.slice(8))}</b>
                      <span className="text-xs text-soft">{WEEKDAYS[new Date(`${i.date}T00:00`).getDay()]}</span>
                    </span>
                    <span className="grid size-9 shrink-0 place-items-center rounded-lg text-white" style={{ background: fill(i.category) }}><Icon className="size-5" aria-label={category(i.category).label} /></span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2"><b className="truncate">{i.org}</b><span className={cn("flex shrink-0 items-center gap-1 text-sm font-bold", S.id === "major" ? "text-sun" : "text-soft")}><S.icon className="size-4" aria-hidden />{S.label}</span></span>
                      <span className="block truncate text-sm text-soft">{i.title}</span>
                    </span>
                    <span className="shrink-0 text-right text-sm">
                      <span className="flex items-center justify-end gap-1 font-semibold text-soft"><A.icon className="size-4" aria-hidden />{A.label}</span>
                      {i.affected && <b>{affectedLabel(i.affected)}</b>}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      ))}
    </div>
  )
}
