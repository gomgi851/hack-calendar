import type { Case } from "@/types"
import { dayLabel, groupBy } from "@/lib/calendar"
import { IncidentItem } from "./IncidentItem"
import { Button } from "./ui/button"

export function ListView({ incidents, months, openId, onOpen, onIncident, onReset }: {
  incidents: Case[]
  /** 여러 달이 섞인 검색 결과면 달 제목을 붙인다 */
  months: boolean
  openId: string | null; onOpen: (i: Case, open: boolean) => void; onIncident: (i: Case) => void; onReset: () => void
}) {
  if (!incidents.length)
    return (
      <div className="grid min-h-60 flex-1 place-content-center justify-items-center gap-3 rounded-xl bg-paper">
        <p className="font-semibold text-soft">맞는 사고 없음</p>
        <Button variant="solid" onClick={onReset}>전체 보기</Button>
      </div>
    )
  return (
    <div className="flex max-w-6xl flex-col gap-8">
      {[...groupBy(incidents, (i) => i.date.slice(0, 7))].map(([m, inMonth]) => (
        <section key={m}>
          {months && <h2 className="mb-2 text-2xl font-black tracking-tight">
            <span className="mr-1.5 text-base font-bold text-soft">{m.slice(0, 4)}</span>{Number(m.slice(5))}월<span className="ml-2 text-alert">{inMonth.length}건</span>
          </h2>}
          <div className="flex flex-col gap-2">
            {[...groupBy(inMonth, (i) => i.date)].map(([d, items]) => (
              <div key={d} className="rounded-xl bg-paper max-sm:bg-transparent [contain-intrinsic-size:auto_320px] [content-visibility:auto] lg:flex">
                <p className="shrink-0 self-start px-5 pt-4 text-[15px] font-bold max-sm:px-0 max-sm:text-soft lg:sticky lg:top-0 lg:w-44">{dayLabel(d)}{items.length > 1 && <span className="ml-2 text-alert lg:ml-0 lg:block">{items.length}건</span>}</p>
                <div className="min-w-0 flex-1 divide-y">
                  {items.map((i) => <IncidentItem key={i.id} wide incident={i} onIncident={onIncident} open={i.id === openId} onToggle={() => onOpen(i, i.id !== openId)} />)}
                </div>
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}
