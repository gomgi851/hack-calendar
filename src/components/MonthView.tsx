import { OctagonAlert } from "lucide-react"
import { useEffect, useRef } from "react"
import type { Case } from "@/types"
import { affectedLabel, dayLabel, getCalendarCells, shiftDay, WEEKDAYS } from "@/lib/calendar"
import { cn } from "@/lib/utils"
import { SeverityBadge } from "./ui/badge"
import { HoverCard, HoverCardContent, HoverCardTrigger } from "./ui/hover-card"

/** 배경은 건수: 1, 4, 8, 14건부터 한 단계씩 진해진다 */
const tint = (n: number) => (n >= 14 ? "bg-day-4" : n >= 8 ? "bg-day-3" : n >= 4 ? "bg-day-2" : "bg-day-1")

export function MonthView({ month, date, today, byDay, onDate }: {
  month: string; date: string; today: string; byDay: Map<string, Case[]>; onDate: (d: string) => void
}) {
  const cells = getCalendarCells(month)
  const grid = useRef<HTMLDivElement>(null)
  const moved = useRef(false)
  const majors = (d: string) => (byDay.get(d) ?? []).filter((i) => i.severity === "major")
  const tabDay = date.startsWith(month) ? date : `${month}-01`

  useEffect(() => {
    const cell = grid.current?.querySelector<HTMLElement>(`[data-day="${date}"]`)
    if (moved.current) cell?.focus()
    // 넓은 화면은 달력만 따로 굴러간다. 여섯째 줄 날짜가 가려지지 않게 한다
    const box = cell?.closest("main")
    if (cell && box) box.scrollTop += Math.max(0, cell.getBoundingClientRect().bottom - box.getBoundingClientRect().bottom)
    moved.current = false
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
    <div className="@container flex flex-col">
      <div className="z-10 grid grid-cols-7 bg-desk pb-2 lg:sticky lg:top-0" aria-hidden>
        {WEEKDAYS.map((w, i) => <span key={w} className={cn("px-2 text-sm font-semibold text-soft max-sm:text-center", i === 0 && "text-alert")}>{w}</span>)}
      </div>
      <div ref={grid} onKeyDown={onKeyDown}
        className="grid auto-rows-[66px] grid-cols-7 gap-[3px] sm:gap-1.5 sm:auto-rows-[clamp(80px,min(12cqw,11.6dvh),112px)] short:sm:auto-rows-[75px]">
        {cells.map((c) => {
          if (!c.inMonth) return <span key={c.date} />
          const items = byDay.get(c.date) ?? []
          const n = items.length
          const major = majors(c.date)
          const future = c.date > today
          const cell = (
            <button
              key={c.date}
              type="button"
              data-day={c.date}
              tabIndex={c.date === tabDay ? 0 : -1}
              disabled={future}
              aria-current={c.date === today ? "date" : undefined}
              aria-pressed={c.date === date}
              aria-label={`${dayLabel(c.date)}, 사고 ${n}건${major.length ? `, 중대 ${major.length}건` : ""}`}
              onClick={() => onDate(c.date)}
              className={cn(
                "relative flex min-w-0 flex-col rounded-lg p-1.5 text-left max-[430px]:p-1 transition-[filter] sm:px-2.5 sm:py-2 short:sm:py-1.5",
                n ? cn(tint(n), "hover:brightness-[.97] dark:hover:brightness-125") : "bg-paper/45 text-soft",
                c.date === date && "outline-[3px] -outline-offset-[3px] outline-ink outline-solid",
              )}
            >
              <span className="flex w-full items-start justify-between gap-1 max-sm:flex-col">
                <span className={cn("text-[13px] leading-5 font-semibold sm:text-sm", c.date === today && "rounded bg-ink px-1 text-paper sm:px-1.5")}>{c.day}</span>
                {n > 0 && (
                  <span className="text-[22px] leading-none font-black tracking-tight whitespace-nowrap max-sm:self-end sm:text-[clamp(24px,3.2cqw,31px)]">{n}<span className="ml-px text-xs font-bold max-[430px]:hidden">건</span></span>
                )}
              </span>
              {n > 0 && (
                // 칸에 다 못 들어가는 이름은 옆 열로 넘어가 잘린다
                <span aria-hidden className="hidden min-h-0 w-full flex-1 basis-0 flex-col flex-wrap content-start overflow-hidden text-[clamp(13px,1.55cqw,15px)] leading-[1.45] sm:flex">
                  {items.map((i) => <span key={i.id} className={cn("w-full truncate", i.severity === "major" ? "font-extrabold" : "font-medium")}>{i.org}</span>)}
                </span>
              )}
              {major.length > 0 && (
                <span aria-hidden className="flex shrink-0 items-center gap-0.5 text-xs leading-none font-bold text-alert-ink max-sm:absolute max-sm:top-2 max-sm:right-1 sm:mt-0.5 sm:gap-1 sm:text-[13px]">
                  <OctagonAlert className="size-3 sm:size-3.5" /><span className="max-sm:hidden">중대</span><span className="max-[430px]:hidden">{major.length}</span>
                </span>
              )}
            </button>
          )
          if (!n) return cell
          // 칸에서 잘린 이름까지 마우스를 올리면 다 보인다
          return (
            <HoverCard key={c.date} openDelay={250} closeDelay={60}>
              <HoverCardTrigger asChild>{cell}</HoverCardTrigger>
              <HoverCardContent className="pointer-events-none">
                <ul className="flex flex-col gap-2.5">
                  {items.map((i) => (
                    <li key={i.id} className="flex items-center gap-2.5 text-[15px] leading-snug">
                      <SeverityBadge level={i.severity} />
                      <b className="min-w-0 flex-1 truncate font-bold">{i.org}</b>
                      {i.affected && <span className="shrink-0 font-semibold">{affectedLabel(i.affected)}</span>}
                    </li>
                  ))}
                </ul>
              </HoverCardContent>
            </HoverCard>
          )
        })}
      </div>
    </div>
  )
}
