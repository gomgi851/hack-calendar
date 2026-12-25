import { ChevronLeft, ChevronRight, ExternalLink } from "lucide-react"
import { useEffect, useRef } from "react"
import type { Case, NewsItem } from "@/types"
import { dayLabel } from "@/lib/calendar"
import { severityOf, TAG } from "@/lib/severity"
import { cn } from "@/lib/utils"
import { IncidentItem } from "./IncidentItem"
import { Button } from "./ui/button"

export function DayPanel({ date, incidents, news, openId, prev, next, onOpen, onIncident, onDate }: {
  date: string; incidents: Case[]; news: NewsItem[]; openId: string | null
  /** 사고가 있는 앞뒤 날짜 */
  prev?: string; next?: string
  onOpen: (id: string | null) => void; onIncident: (i: Case) => void; onDate: (d: string) => void
}) {
  const scroller = useRef<HTMLDivElement>(null)
  useEffect(() => {
    // 날짜가 바뀔 때만 움직인다. 검색 결과나 '비슷한 사고'로 왔으면 그 사고가 보이게 한다
    const box = scroller.current
    const el = openId && document.getElementById(`i-${openId}`)
    box?.scrollTo(0, el ? el.offsetTop - box.offsetTop : 0)
  }, [date])
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center border-b py-1.5 pr-1.5 pl-4">
        <h2 className="mr-auto text-lg font-extrabold tracking-tight">{dayLabel(date)}<span className="ml-2 text-alert">{incidents.length}건</span></h2>
        <Button size="icon" disabled={!prev} onClick={() => prev && onDate(prev)} aria-label="이전 사고 날짜" title="이전 사고 날짜"><ChevronLeft className="size-6" /></Button>
        <Button size="icon" disabled={!next} onClick={() => next && onDate(next)} aria-label="다음 사고 날짜" title="다음 사고 날짜"><ChevronRight className="size-6" /></Button>
      </div>
      <div ref={scroller} className="min-h-0 flex-1 lg:overflow-y-auto lg:overscroll-contain">
        {incidents.map((i) => <IncidentItem key={i.id} incident={i} onIncident={onIncident} open={i.id === openId} onToggle={() => onOpen(i.id === openId ? null : i.id)} />)}
        {!incidents.length && <p className="px-4 py-6 font-semibold text-soft">등록된 사고 없음</p>}
        {news.length > 0 && (
          <section className="border-t-[6px] border-desk px-4 py-3">
            <h3 className="font-extrabold">이날 뉴스</h3>
            <ul className="-mx-2">
              {news.map((n) => (
                <li key={n.id}>
                  <a href={n.url} target="_blank" rel="noreferrer" className="flex items-start gap-2 rounded-lg px-2 py-2 text-[15px] leading-snug hover:bg-shade">
                    <span className={cn("w-9 shrink-0 rounded-md py-0.5 text-center text-xs font-bold", n.severity && TAG[n.severity])}>{n.severity && severityOf(n.severity).label}</span>
                    <span className="flex-1">{n.title}<span className="ml-1.5 text-sm text-soft">{n.publisher}</span></span>
                    <ExternalLink className="mt-0.5 size-4 shrink-0 text-soft" aria-hidden />
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  )
}
