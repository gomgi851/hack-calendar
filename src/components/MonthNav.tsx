import NumberFlow from "@number-flow/react"
import { ChevronLeft, ChevronRight } from "lucide-react"
import type { Case } from "@/types"
import { cn } from "@/lib/utils"
import { SeverityBar } from "./SeverityBar"
import { Button } from "./ui/button"

/** 지금 보는 달과 건수. 휴대폰이 아니면 그 아래 열두 달 */
export function MonthNav({ month, first, last, byMonth, onStep, onMonth, onToday }: {
  month: string; first: string; last: string; byMonth: Map<string, Case[]>
  onStep: (n: number) => void; onMonth: (m: string) => void; onToday: () => void
}) {
  const year = month.slice(0, 4)
  const months = Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, "0")}`)
  const max = Math.max(...months.map((m) => byMonth.get(m)?.length ?? 0))
  return (
    <div className="flex flex-col gap-3 xl:gap-4">
      <div className="flex items-center gap-1">
        <h2 aria-live="polite" className="mr-auto flex items-baseline gap-x-3 leading-none tracking-tight whitespace-nowrap">
          <span className="text-[34px] font-black sm:text-4xl"><span className="mr-2 text-lg font-bold text-soft max-sm:hidden sm:text-xl">{year}</span>{Number(month.slice(5))}월</span>
          <span className="text-[34px] font-black text-alert sm:text-4xl"><NumberFlow value={byMonth.get(month)?.length ?? 0} /><span className="ml-0.5 text-lg font-bold sm:text-xl">건</span></span>
        </h2>
        <Button variant="paper" size="icon" aria-label="이전 달" title="이전 달" disabled={month <= first} onClick={() => onStep(-1)}><ChevronLeft className="size-6" /></Button>
        <Button variant="paper" className={cn("max-[380px]:hidden", month === last && "max-sm:hidden")} onClick={onToday}>오늘</Button>
        <Button variant="paper" size="icon" aria-label="다음 달" title="다음 달" disabled={month >= last} onClick={() => onStep(1)}><ChevronRight className="size-6" /></Button>
      </div>
      <div role="group" aria-label={`${year}년`} className="grid grid-cols-12 gap-1.5 max-sm:hidden">
        {months.map((m) => {
          const items = byMonth.get(m) ?? []
          const n = items.length
          const off = m < first || m > last
          return (
            <button
              key={m}
              type="button"
              disabled={off}
              aria-pressed={m === month}
              aria-label={`${Number(m.slice(5))}월, ${n}건`}
              onClick={() => onMonth(m)}
              className={cn(
                "flex min-w-0 flex-col items-center rounded-lg px-2 pt-1.5 pb-1.5 leading-none transition-colors",
                m === month ? "bg-paper" : "text-soft hover:bg-paper/60 hover:text-ink",
                off && "opacity-40",
              )}
            >
              <span className="flex h-[60px] w-full short:h-9 short:[--bar:1rem] max-w-12 flex-col items-center justify-end gap-1">
                {n > 0 && <><span className="text-[15px] font-extrabold">{n}</span><SeverityBar items={items} max={max} /></>}
              </span>
              <span className={cn("mt-1.5 text-sm", m === month ? "font-extrabold" : "font-medium")}>{Number(m.slice(5))}월</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
