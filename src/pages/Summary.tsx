import { ChevronLeft, ChevronRight } from "lucide-react"
import { useMemo, useState } from "react"
import { FILL, SeverityBar } from "@/components/SeverityBar"
import { SeverityBadge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { dayLabel, shiftDay, shortDay, todayKST, WEEKDAYS } from "@/lib/calendar"
import { category } from "@/lib/meta"
import { SEVERITIES } from "@/lib/severity"
import { weekSummary } from "@/lib/summary"
import { swipe } from "@/lib/swipe"
import { usePhone } from "@/lib/usePhone"
import type { Case } from "@/types"

const CARD = "rounded-xl bg-paper p-6 max-sm:bg-transparent max-sm:p-0"

/** 7일씩 보는 요약 */
export default function Summary({ cases, onOpen }: { cases: Case[]; onOpen: (search: string) => void }) {
  const [back, setBack] = useState(0)
  const phone = usePhone()
  const end = shiftDay(useMemo(todayKST, []), -7 * back)
  const { items, before, days, top, cats } = useMemo(() => weekSummary(cases, end), [cases, end])
  const first = cases.at(-1)?.date ?? end
  const prev = days[0].date > first ? () => setBack(back + 1) : undefined
  const next = back ? () => setBack(back - 1) : undefined
  const max = Math.max(...days.map((d) => d.items.length))
  const diff = items.length - before
  return (
    <main {...(phone && swipe(prev, next))} className="mx-auto grid w-full max-w-5xl touch-pan-y touch-pinch-zoom content-start gap-6 max-sm:gap-10 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <section className={`${CARD} lg:col-span-2`}>
        <div className="flex items-center gap-1">
          <h2 aria-live="polite" className="mr-auto flex items-baseline gap-x-3 leading-none font-black tracking-tight whitespace-nowrap">
            <span className="text-[26px] sm:text-3xl">{back ? `${shortDay(days[0].date)}부터` : "최근 7일"}</span>
            <span className="text-[34px] text-alert sm:text-4xl">{items.length}<span className="ml-0.5 text-lg font-bold sm:text-xl">건</span></span>
          </h2>
          <Button variant="paper" size="icon" className="sm:bg-shade" aria-label="이전 7일" title="이전 7일" disabled={!prev} onClick={prev}><ChevronLeft className="size-6" /></Button>
          <Button variant="paper" size="icon" className="sm:bg-shade" aria-label="다음 7일" title="다음 7일" disabled={!next} onClick={next}><ChevronRight className="size-6" /></Button>
        </div>
        <p className="mt-2 text-[15px] font-semibold text-soft">{diff ? `직전 7일보다 ${Math.abs(diff)}건 ${diff > 0 ? "많음" : "적음"}` : "직전 7일과 같음"}</p>
        <div className="mt-6 grid grid-cols-7 gap-1.5 [--bar:7rem]">
          {days.map((d) => (
            <button key={d.date} type="button" onClick={() => onOpen(`?d=${d.date}&c=`)} aria-label={`${dayLabel(d.date)}, 사고 ${d.items.length}건`} className="flex min-w-0 flex-col items-center rounded-lg pb-2 leading-none hover:bg-shade">
              <span className="flex h-36 w-full max-w-12 flex-col items-center justify-end gap-1.5 px-1">
                <span className="text-[17px] font-extrabold">{d.items.length}</span>
                {d.items.length > 0 && <SeverityBar items={d.items} max={max} />}
              </span>
              <span className="mt-2.5 text-sm font-semibold">{WEEKDAYS[new Date(d.date).getUTCDay()]}</span>
              <span className="mt-1.5 text-[13px] text-soft">{Number(d.date.slice(8))}</span>
            </button>
          ))}
        </div>
        <ul className="mt-5 flex justify-center gap-5 text-[15px] font-semibold">
          {SEVERITIES.map((s) => <li key={s.id} className="flex items-center gap-1.5"><span aria-hidden className={`size-2.5 rounded-[3px] ${FILL[s.id]}`} />{s.label} <b className="font-extrabold">{items.filter((i) => i.severity === s.id).length}</b></li>)}
        </ul>
      </section>
      {top.length > 0 && (
        <section className={CARD}>
          <h3 className="mb-1 text-xl font-extrabold tracking-tight">큰 사고</h3>
          <ul className="divide-y">
            {top.map((i) => (
              <li key={i.id}>
                <button type="button" onClick={() => onOpen(`?id=${i.id}`)} className="flex w-full items-center gap-3 py-4 text-left hover:bg-shade">
                  <span className="min-w-0 flex-1">
                    <span className="flex items-start gap-2"><SeverityBadge level={i.severity} /><b className="min-w-0 flex-1 text-lg leading-[22px] font-extrabold tracking-tight">{i.org}</b></span>
                    <span className="mt-1.5 block text-[15px] leading-snug text-pretty">{i.title}</span>
                  </span>
                  <ChevronRight className="size-5 shrink-0 text-soft" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {cats.length > 0 && (
        <section className={`${CARD} self-start`}>
          <h3 className="mb-4 text-xl font-extrabold tracking-tight">분야</h3>
          <ul className="flex flex-col gap-3.5">
            {cats.map(([id, n]) => {
              const { label, icon: Icon } = category(id)
              return (
                <li key={id} className="grid grid-cols-[7rem_minmax(0,1fr)_2rem] items-center gap-2 text-[15px] font-semibold">
                  <span className="flex items-center gap-2 whitespace-nowrap"><Icon className="size-[18px] text-soft" aria-hidden />{label}</span>
                  <span aria-hidden className="h-2.5 rounded-r-[4px] bg-heat-3" style={{ width: `${(n / cats[0][1]) * 100}%` }} />
                  <span className="text-right font-extrabold">{n}</span>
                </li>
              )
            })}
          </ul>
        </section>
      )}
    </main>
  )
}
