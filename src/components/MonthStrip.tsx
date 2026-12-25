import { useEffect, useRef } from "react"
import type { Incident } from "@/types"
import { CATEGORIES, fill } from "@/lib/meta"
import { cn } from "@/lib/utils"

/** 전체 기간을 한 줄로: 막대 하나가 한 달, 조각 하나가 사고 한 건 */
export function MonthStrip({ months, month, byMonth, onMonth }: {
  months: string[]; month: string; byMonth: Map<string, Incident[]>; onMonth: (m: string) => void
}) {
  const box = useRef<HTMLDivElement>(null)
  const max = Math.max(1, ...months.map((m) => byMonth.get(m)?.length ?? 0))
  useEffect(() => {
    const el = box.current?.querySelector<HTMLElement>("[aria-pressed=true]")
    if (el && box.current) box.current.scrollLeft = el.offsetLeft - box.current.clientWidth / 2 + el.clientWidth / 2
  }, [month])
  return (
    <div ref={box} role="group" aria-label="달 이동" className="relative flex overflow-x-auto rounded-xl bg-paper px-1.5 py-1 [scrollbar-width:none]">
      {months.map((m) => {
        const items = byMonth.get(m) ?? []
        const n = Number(m.slice(5))
        return (
          <button
            key={m}
            type="button"
            aria-pressed={m === month}
            aria-label={`${m.slice(0, 4)}년 ${n}월, ${items.length}건`}
            title={`${m.slice(0, 4)}년 ${n}월 ${items.length}건`}
            onClick={() => onMonth(m)}
            className={cn("flex min-w-9 flex-1 flex-col items-center justify-end gap-1 rounded-lg pt-1 pb-0.5 -outline-offset-2 hover:bg-shade", m === month && "bg-shade")}
          >
            <span className="flex w-4 flex-col gap-px" aria-hidden>
              {CATEGORIES.flatMap((c) => items.filter((i) => i.category === c.id)).map((i) => (
                <span key={i.id} className="w-full rounded-[1px]" style={{ height: Math.min(7, 40 / max), background: fill(i.category) }} />
              ))}
            </span>
            <span className={cn("text-xs leading-4 font-semibold whitespace-nowrap text-soft", m === month && "font-extrabold text-ink")}>
              {n === 1 || m === months[0] ? `${m.slice(2, 4)}.${n}` : n}
            </span>
          </button>
        )
      })}
    </div>
  )
}
