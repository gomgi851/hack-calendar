import { useState } from "react"
import { ExternalLink, TrendingDown, TrendingUp } from "lucide-react"
import type { JobsFile } from "@/types"
import { todayKST } from "@/lib/calendar"
import { cn } from "@/lib/utils"

const W = 400
const H = 150
export const format = (v: number) => (v >= 10000 ? new Intl.NumberFormat("ko-KR", { notation: "compact", maximumFractionDigits: 1 }).format(v) : v.toLocaleString("ko-KR", { maximumFractionDigits: 1 }))
const label = (period: string) => (period.includes("-") ? `${period.slice(0, 4)}년 ${Number(period.slice(5))}월` : `${period}년`)

/** 값이 12개(1년 월별)까지는 막대, 그보다 많으면 선. 가리킨 시점의 값이 위 숫자에 뜬다 */
export function Chart({ series: s }: { series: JobsFile["series"][number] }) {
  const [at, setAt] = useState<number | null>(null)
  const n = s.points.length
  const i = at ?? n - 1
  const point = s.points[i]
  const before = s.points[i - 1]
  // 비율끼리는 %로 견주면 부풀려 보이므로 차이(%p)를 쓴다
  const share = s.unit === "%" || s.unit === "pt"
  // 아직 끝나지 않은 달을 지난달 전체와 견주면 줄어든 것처럼 보인다
  const partial = !share && point.period === todayKST().slice(0, 7)
  const change = partial || !before || (!share && !before.value) ? null : share ? point.value - before.value : ((point.value - before.value) / Math.abs(before.value)) * 100
  const bars = n <= 12
  const values = s.points.map((p) => p.value)
  // 막대는 길이로 읽으므로 0에서 시작한다. 선은 움직임이 보이게 값 범위에 맞춘다
  const low = Math.min(...values)
  const high = Math.max(...values)
  const min = bars ? Math.min(0, low) : low - (high - low || 1) * 0.1
  const max = bars ? Math.max(0, high) : high + (high - low || 1) * 0.1
  const step = W / n
  const x = (k: number) => step * (k + 0.5)
  const y = (v: number) => H - ((v - min) / (max - min || 1)) * (H - 6)
  const bar = Math.min(44, step * 0.62)

  const move = (e: React.PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    setAt(Math.max(0, Math.min(n - 1, Math.floor(((e.clientX - box.left) / box.width) * n))))
  }
  const key = (e: React.KeyboardEvent) => {
    const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]
    if (!d) return
    e.preventDefault()
    setAt(Math.max(0, Math.min(n - 1, i + d)))
  }
  return (
    <figure className="flex min-w-0 flex-col rounded-xl bg-paper p-5">
      <figcaption className="flex items-start justify-between gap-3">
        <h3 className="font-extrabold text-balance">{s.label}</h3>
        <a href={s.source.url} target="_blank" rel="noreferrer" title={s.source.title} aria-label={`${s.source.publisher}, ${s.source.title}`} className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-soft hover:text-ink max-sm:-m-3 max-sm:p-3"><span className="max-sm:hidden">{s.source.publisher}</span><ExternalLink className="size-3.5 max-sm:size-[18px]" aria-hidden /></a>
      </figcaption>
      <p aria-live="polite" className="mt-2 flex flex-wrap items-baseline gap-x-2.5">
        <span className="text-3xl font-black tracking-tight">{format(point.value)}<span className="ml-0.5 text-base font-bold">{s.unit}</span></span>
        {change !== null && <span className="font-bold">{change > 0 ? <TrendingUp className="mr-1 inline size-4 align-[-2px]" aria-label="증가" /> : change < 0 ? <TrendingDown className="mr-1 inline size-4 align-[-2px]" aria-label="감소" /> : null}{Math.abs(change).toLocaleString("ko-KR", { maximumFractionDigits: 1 })}{s.unit === "%" ? "%p" : s.unit === "pt" ? "pt" : "%"}</span>}
        <span className="text-[15px] font-semibold text-soft">{label(point.period)}{partial && " 집계 중"}</span>
      </p>
      <svg
        viewBox={`0 0 ${W} ${H}`} tabIndex={0} role="img" aria-label={`${s.label}: ${s.points.map((p) => `${label(p.period)} ${format(p.value)}${s.unit}`).join(", ")}`}
        onPointerMove={move} onPointerDown={move} onPointerLeave={() => setAt(null)} onBlur={() => setAt(null)} onKeyDown={key}
        className="mt-4 w-full touch-pan-y rounded-md" preserveAspectRatio="none" style={{ height: H }}
      >
        {bars ? s.points.map((p, k) => (
          <path key={p.period} d={`M${x(k) - bar / 2} ${y(0)}V${y(p.value) + 4}q0-4 4-4h${bar - 8}q4 0 4 4V${y(0)}z`} className={cn("transition-[fill]", k === i ? "fill-red" : "fill-heat-2")} />
        )) : (
          <>
            <path d={`M${s.points.map((p, k) => `${x(k)} ${y(p.value)}`).join("L")}`} fill="none" className="stroke-red" strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
            {at !== null && <path d={`M${x(i)} 0V${H}`} className="stroke-soft" strokeWidth="1" vectorEffect="non-scaling-stroke" />}
            {/* 길이가 0인 둥근 선은 가로로 늘어나도 동그란 점으로 남는다 */}
            <path d={`M${x(i)} ${y(point.value)}h0`} className="stroke-red" strokeWidth="10" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          </>
        )}
        <path d={`M0 ${H}H${W}`} className="stroke-line" strokeWidth="1" vectorEffect="non-scaling-stroke" />
      </svg>
      <div className={cn("mt-1.5 flex text-xs font-medium text-soft", !bars && "justify-between")} aria-hidden>
        {bars ? s.points.map((p) => <span key={p.period} className="flex-1 text-center">{p.period.length > 4 ? <>{Number(p.period.slice(5))}<span className="max-sm:hidden">월</span></> : p.period}</span>)
          : <><span>{label(s.points[0].period)}</span><span>{label(s.points[n - 1].period)}</span></>}
      </div>
    </figure>
  )
}
