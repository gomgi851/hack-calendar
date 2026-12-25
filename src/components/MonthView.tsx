import { useEffect, useRef } from "react"
import type { Case } from "@/types"
import { DAY_STEPS, dayLabel, getCalendarCells, heat, shiftDay, WEEKDAYS } from "@/lib/calendar"
import { cn } from "@/lib/utils"

export function MonthView({ month, date, today, byDay, onDate }: {
  month: string; date: string; today: string; byDay: Map<string, Case[]>; onDate: (d: string) => void
}) {
  const cells = getCalendarCells(month)
  const grid = useRef<HTMLDivElement>(null)
  const moved = useRef(false)
  const tabDay = date.startsWith(month) ? date : `${month}-01`

  useEffect(() => {
    if (!moved.current) return
    moved.current = false
    grid.current?.querySelector<HTMLElement>(`[data-day="${date}"]`)?.focus()
  }, [date])

  const onKeyDown = (e: React.KeyboardEvent) => {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key]
    const from = (e.target as HTMLElement).dataset.day
    if (!step || !from) return
    e.preventDefault()
    const next = shiftDay(from, step)
    if (next > today) return
    moved.current = true
    onDate(next)
  }

  return (
    <div className="@container flex min-h-0 flex-1 flex-col">
      <div className="grid grid-cols-7 pb-1" aria-hidden>
        {WEEKDAYS.map((w, i) => <span key={w} className={cn("px-2 text-sm font-semibold text-soft max-sm:text-center", i === 0 && "text-alert")}>{w}</span>)}
      </div>
      <div ref={grid} onKeyDown={onKeyDown} style={{ "--rows": Math.ceil(cells.length / 7) } as React.CSSProperties}
        // 칸이 세로로 길어지지 않게 한 줄 높이를 칸 너비보다 낮게 묶는다
        className="grid flex-1 auto-rows-fr grid-cols-7 gap-[3px] sm:max-h-[calc(var(--rows)*max(111px,12.2cqw))]">
        {cells.map((c) => {
          if (!c.inMonth) return <span key={c.date} />
          const items = byDay.get(c.date) ?? []
          const n = items.length
          const future = c.date > today
          return (
            <button
              key={c.date}
              type="button"
              data-day={c.date}
              tabIndex={c.date === tabDay ? 0 : -1}
              disabled={future}
              aria-current={c.date === today ? "date" : undefined}
              aria-pressed={c.date === date}
              aria-label={`${dayLabel(c.date)}, 사고 ${n}건`}
              onClick={() => onDate(c.date)}
              className={cn(
                "flex min-h-[62px] min-w-0 flex-col rounded-md p-1.5 text-left transition-[filter] hover:brightness-[.97] sm:min-h-[104px] sm:p-2 dark:hover:brightness-125",
                heat(n, DAY_STEPS),
                future && "bg-paper/45 text-soft",
                c.date === date && "outline-[3px] -outline-offset-[3px] outline-ink outline-solid",
              )}
            >
              <span className="flex w-full items-start justify-between gap-1 max-sm:flex-col">
                <span className={cn("text-[13px] leading-5 font-semibold sm:text-[15px]", c.date === today && "rounded bg-ink px-1.5 text-paper")}>{c.day}</span>
                {n > 0 && (
                  <span className="text-[26px] leading-none font-black tracking-tight max-sm:self-end sm:text-[clamp(28px,2.6cqw,42px)]">{n}<span className="ml-px text-xs font-bold sm:text-sm">건</span></span>
                )}
              </span>
              {n > 0 && (
                // 칸에 다 못 들어가는 이름은 옆 열로 넘어가 잘린다
                <span aria-hidden className="mt-1 hidden min-h-0 w-full flex-1 basis-0 flex-col flex-wrap content-start overflow-hidden text-[clamp(13px,1cqw,16px)] leading-[1.46] sm:flex">
                  {items.map((i) => <span key={i.id} className={cn("w-full truncate", i.severity === "major" ? "font-extrabold" : "font-medium")}>{i.org}</span>)}
                </span>
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}
