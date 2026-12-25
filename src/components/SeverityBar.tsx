import type { Case } from "@/types"
import { SEVERITIES, type Severity } from "@/lib/severity"
import { cn } from "@/lib/utils"

const FILL: Record<Severity, string> = { major: "bg-red", caution: "bg-heat-3", minor: "bg-mute" }

/** 심각도 비율로 나눈 막대. 길이는 max 에 견준 건수다 */
export function SeverityBar({ items, max, vertical, className }: { items: Case[]; max: number; vertical?: boolean; className?: string }) {
  const share = items.length / Math.max(max, 1)
  return (
    <span aria-hidden className={cn("flex gap-px overflow-hidden", vertical ? "min-h-[3px] w-full flex-col-reverse rounded-t-[4px]" : "min-w-1.5 rounded-full", className)} style={vertical ? { height: `calc(${share} * var(--bar, 2.5rem))` } : { width: `${share * 100}%` }}>
      {SEVERITIES.map((s) => {
        const n = items.filter((i) => i.severity === s.id).length
        return n > 0 && <span key={s.id} className={cn("min-h-0 min-w-0 basis-0", FILL[s.id])} style={{ flexGrow: n }} />
      })}
    </span>
  )
}
