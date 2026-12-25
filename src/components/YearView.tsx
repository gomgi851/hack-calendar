import type { Incident } from "@/types"
import { dayLabel, getCalendarCells } from "@/lib/calendar"
import { fill } from "@/lib/meta"
import { cn } from "@/lib/utils"

interface Props {
  year: string
  date: string
  today: string
  byDay: Map<string, Incident[]>
  onDate: (d: string) => void
  onMonth: (m: string) => void
}

export function YearView({ year, date, today, byDay, onDate, onMonth }: Props) {
  return (
    <div className="grid h-full grid-cols-1 gap-2 min-[420px]:grid-cols-2 md:grid-cols-3 2xl:grid-cols-4">
      {Array.from({ length: 12 }, (_, n) => `${year}-${String(n + 1).padStart(2, "0")}`).map((m) => {
        const cells = getCalendarCells(m)
        const count = cells.reduce((s, c) => s + (c.inMonth ? (byDay.get(c.date)?.length ?? 0) : 0), 0)
        const future = m > today.slice(0, 7)
        return (
          <section key={m} className={cn("rounded-xl bg-paper p-2.5", future && "opacity-45")}>
            <button type="button" disabled={future} onClick={() => onMonth(m)} className="mb-1 flex w-full items-baseline justify-between rounded-md px-1.5 py-1 text-lg font-extrabold hover:bg-shade">
              {Number(m.slice(5))}월
              {count > 0 && <span className="text-sm font-bold text-soft">{count}건</span>}
            </button>
            <div className="grid grid-cols-7 gap-0.5">
              {cells.map((c) => {
                if (!c.inMonth) return <span key={c.date} />
                const items = byDay.get(c.date) ?? []
                const base = "grid h-7 place-items-center rounded-[5px] text-[13px]"
                if (!items.length)
                  return <span key={c.date} className={cn(base, "text-soft", c.date === today && "font-bold text-ink underline underline-offset-2")}>{c.day}</span>
                return (
                  <button
                    key={c.date}
                    type="button"
                    onClick={() => onDate(c.date)}
                    title={items.map((i) => i.org).join(", ")}
                    aria-label={`${dayLabel(c.date)}, ${items.map((i) => i.org).join(", ")}`}
                    style={{ background: stripes(items) }}
                    className={cn(base, "font-bold text-white hover:brightness-110", c.date === date && "ring-2 ring-ink ring-offset-1 ring-offset-paper")}
                  >
                    {c.day}
                  </button>
                )
              })}
            </div>
          </section>
        )
      })}
    </div>
  )
}

/** 같은 날 여러 분야면 칸을 분야 색으로 나눈다 */
function stripes(items: Incident[]) {
  const cats = [...new Set(items.map((i) => i.category))]
  if (cats.length === 1) return fill(cats[0])
  const w = 100 / cats.length
  return `linear-gradient(90deg, ${cats.map((c, n) => `${fill(c)} ${n * w}% ${(n + 1) * w}%`).join(", ")})`
}
