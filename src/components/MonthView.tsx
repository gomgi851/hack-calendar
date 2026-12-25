import { useEffect, useRef } from "react"
import type { Incident } from "@/types"
import { dayLabel, getCalendarCells, shiftDay, WEEKDAYS } from "@/lib/calendar"
import { category, fill, iconColor, STATUS } from "@/lib/meta"
import { cn } from "@/lib/utils"

interface Props {
  month: string
  date: string
  today: string
  activeId: string | null
  byDay: Map<string, Incident[]>
  onDate: (d: string) => void
  onIncident: (i: Incident) => void
}

export function MonthView({ month, date, today, activeId, byDay, onDate, onIncident }: Props) {
  const cells = getCalendarCells(month)
  const weeks = cells.length / 7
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
    <div className="flex h-full flex-col rounded-xl bg-paper">
      <div className="grid grid-cols-7 border-b" aria-hidden>
        {WEEKDAYS.map((w, i) => (
          <div key={w} className={cn("py-1.5 text-center text-sm font-bold text-soft lg:px-2.5 lg:text-left", i === 0 && "text-sun", i === 6 && "text-sat")}>{w}</div>
        ))}
      </div>
      <div ref={grid} onKeyDown={onKeyDown} className="grid flex-1 grid-cols-7" style={{ gridTemplateRows: `repeat(${weeks}, minmax(0, 1fr))` }}>
        {cells.map((c, i) => {
          const items = c.inMonth ? (byDay.get(c.date) ?? []) : []
          const future = c.date > today
          const selected = c.date === date
          const room = items.length > 3 ? 2 : 3
          return (
            <div
              key={c.date}
              className={cn(
                "relative flex min-h-[76px] min-w-0 flex-col gap-1 border-line p-1 lg:min-h-[92px] lg:p-1.5",
                i % 7 !== 6 && "border-r",
                i < cells.length - 7 && "border-b",
                selected && "bg-shade",
              )}
            >
              <button
                type="button"
                data-day={c.date}
                tabIndex={c.date === tabDay ? 0 : -1}
                disabled={future}
                aria-current={c.date === today ? "date" : undefined}
                aria-pressed={selected}
                aria-label={`${dayLabel(c.date)}, 사고 ${items.length}건`}
                onClick={() => onDate(c.date)}
                className="absolute inset-0 -outline-offset-2"
              />
              <span
                aria-hidden
                className={cn(
                  "pointer-events-none relative self-center text-[15px] leading-6 font-bold lg:self-start lg:px-1 lg:text-lg",
                  c.weekday === 0 && "text-sun",
                  c.weekday === 6 && "text-sat",
                  (!c.inMonth || future) && "font-medium opacity-35",
                  c.date === today && "rounded-md bg-ink px-1.5 text-paper opacity-100 lg:px-1.5",
                )}
              >
                {c.day}
              </span>
              {items.length > 0 && (
                <>
                  <span aria-hidden className="pointer-events-none absolute top-2 right-2.5 hidden text-sm leading-6 font-bold text-soft lg:block">{items.length}건</span>
                  <span aria-hidden className="pointer-events-none relative flex flex-wrap justify-center gap-0.5 lg:hidden">
                    {items.slice(0, items.length > 4 ? 3 : 4).map((it) => {
                      const Icon = category(it.category).icon
                      return (
                        <span key={it.id} className="grid size-[19px] place-items-center rounded-[5px] text-white" style={{ background: fill(it.category) }}>
                          <Icon className="size-[13px]" />
                        </span>
                      )
                    })}
                    {items.length > 4 && <span className="grid h-[19px] place-items-center text-xs font-bold text-soft">+{items.length - 3}</span>}
                  </span>
                  <span aria-hidden className="pointer-events-none relative text-center text-xs leading-none font-bold text-soft lg:hidden">{items.length}건</span>
                  <span className="relative hidden flex-col gap-[3px] lg:flex">
                    {items.slice(0, room).map((it) => <Stamp key={it.id} incident={it} active={it.id === activeId} onClick={() => onIncident(it)} />)}
                    {items.length > room && (
                      <button type="button" tabIndex={-1} onClick={() => onDate(c.date)} className="rounded px-1.5 text-left text-[13px] font-bold text-soft hover:text-ink">+{items.length - room}</button>
                    )}
                  </span>
                </>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}

function Stamp({ incident: i, active, onClick }: { incident: Incident; active: boolean; onClick: () => void }) {
  const Icon = category(i.category).icon
  const claimed = i.status === "claimed"
  return (
    <button
      type="button"
      onClick={onClick}
      title={`${i.org} ${i.title}${i.status === "confirmed" ? "" : ` (${STATUS[i.status]})`}`}
      style={claimed ? { color: iconColor(i.category), borderColor: iconColor(i.category) } : { background: fill(i.category), borderColor: fill(i.category) }}
      className={cn(
        "flex h-[25px] w-full min-w-0 items-center gap-1 rounded-[5px] border-[1.5px] px-1 text-left text-[13px] leading-none font-semibold hover:brightness-110",
        claimed ? "border-dashed bg-paper" : "text-white",
        active && "ring-2 ring-ink ring-offset-1 ring-offset-paper",
      )}
    >
      <Icon className="size-3.5 shrink-0" aria-hidden />
      <span className="truncate py-1">{i.org}</span>
    </button>
  )
}
