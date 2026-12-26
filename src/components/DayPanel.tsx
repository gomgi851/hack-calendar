import { ChevronLeft, ChevronRight, ExternalLink } from "lucide-react"
import { useEffect, useRef } from "react"
import type { Case, NewsItem } from "@/types"
import { dayLabel, shortDay } from "@/lib/calendar"
import { usePhone } from "@/lib/usePhone"
import { IncidentItem } from "./IncidentItem"
import { SeverityBadge } from "./ui/badge"
import { Button } from "./ui/button"
import { More } from "./ui/more"
import { ScrollArea } from "./ui/scroll-area"

export function DayPanel({ date, incidents, followed, news, openId, prev, next, onOpen, onIncident, onDate }: {
  date: string; incidents: Case[]; followed: Case[]; news: NewsItem[]; openId: string | null
  /** 사고가 있는 앞뒤 날짜 */
  prev?: string; next?: string
  onOpen: (id: string | null) => void; onIncident: (i: Case) => void; onDate: (d: string) => void
}) {
  const phone = usePhone()
  const scroller = useRef<HTMLDivElement>(null)
  useEffect(() => {
    // 날짜가 바뀔 때만 움직인다. 검색 결과나 '비슷한 사고'로 왔으면 그 사고가 보이게 한다
    const box = scroller.current
    const el = openId && document.getElementById(`i-${openId}`)
    if (phone) { if (el) el.scrollIntoView() }
    else box?.scrollTo(0, el ? el.offsetTop - box.offsetTop : 0)
  }, [date])
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center border-b py-2 pr-2 pl-5 max-sm:sticky max-sm:top-0 max-sm:z-20 max-sm:-mx-5 max-sm:border-0 max-sm:bg-desk max-sm:py-1">
        <h2 className="mr-auto text-lg font-extrabold tracking-tight max-sm:text-xl">{dayLabel(date)}<span className="ml-2 text-alert">{incidents.length}건</span></h2>
        <Button size="icon" disabled={!prev} onClick={() => prev && onDate(prev)} aria-label="이전 사고 날짜" title="이전 사고 날짜"><ChevronLeft className="size-6" /></Button>
        <Button size="icon" disabled={!next} onClick={() => next && onDate(next)} aria-label="다음 사고 날짜" title="다음 사고 날짜"><ChevronRight className="size-6" /></Button>
      </div>
      <ScrollArea viewportRef={scroller} className="flex-1">
        <More key={date} items={incidents} first={phone ? 5 : incidents.length} all={incidents.findIndex((i) => i.id === openId) > 4} unit="건">
          {(i) => <li key={i.id} className="border-b last:border-b-0"><IncidentItem incident={i} onIncident={onIncident} open={i.id === openId} onToggle={() => onOpen(i.id === openId ? null : i.id)} /></li>}
        </More>
        {!incidents.length && <p className="px-5 py-8 font-semibold max-sm:px-0 text-soft">등록된 사고 없음</p>}
        {followed.length > 0 && (
          <section className="border-t-[6px] border-desk px-5 py-5 max-sm:border-0 max-sm:px-0 max-sm:pt-8">
            <h3 className="mb-1.5 font-extrabold max-sm:text-xl">후속 보도</h3>
            <More items={followed} first={3} unit="건" className="-mx-2">
              {(i) => (
                <li key={i.id}>
                  <button type="button" onClick={() => onIncident(i)} className="flex w-full items-start gap-3 rounded-lg px-2 py-2.5 text-left text-[15px] leading-snug hover:bg-shade">
                    <SeverityBadge level={i.severity} />
                    <span className="flex-1"><b className="mr-1.5 font-extrabold max-sm:mr-0 max-sm:mb-1 max-sm:block max-sm:text-base max-sm:leading-[22px]">{i.org}</b>{i.title}</span>
                    <span className="flex shrink-0 items-center text-sm font-semibold max-sm:hidden">{shortDay(i.date)}<ChevronRight className="size-4 text-soft" aria-hidden /></span>
                  </button>
                </li>
              )}
            </More>
          </section>
        )}
        {news.length > 0 && (
          <section className="border-t-[6px] border-desk px-5 py-5 max-sm:border-0 max-sm:px-0 max-sm:pt-8">
            <h3 className="mb-1.5 font-extrabold max-sm:text-xl">이날 뉴스</h3>
            <More items={news} first={3} unit="건" className="-mx-2">
              {(n) => (
                <li key={n.id}>
                  <a href={n.url} target="_blank" rel="noreferrer" className="flex items-start gap-3 rounded-lg px-2 py-2.5 text-[15px] leading-snug hover:bg-shade">
                    {news.some((x) => x.severity) && <SeverityBadge level={n.severity} />}
                    <span className="flex-1">{n.title}<span className="ml-1.5 text-sm text-soft">{n.publisher}</span></span>
                    <ExternalLink className="mt-0.5 size-4 shrink-0 text-soft" aria-hidden />
                  </a>
                </li>
              )}
            </More>
          </section>
        )}
      </ScrollArea>
    </div>
  )
}
