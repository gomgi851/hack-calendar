import type { Case } from "@/types"
import { SEVERITIES, type Severity } from "@/lib/severity"
import { cn } from "@/lib/utils"

export const FILL: Record<Severity, string> = { major: "bg-red", caution: "bg-heat-3", minor: "bg-mute" }

/** 심각도 비율로 쌓은 세로 막대. 높이는 max 에 견준 건수다 */
export function SeverityBar({ items, max }: { items: Case[]; max: number }) {
  return (
    <span aria-hidden className="flex min-h-[3px] w-full flex-col-reverse gap-px overflow-hidden rounded-t-[4px]" style={{ height: `calc(${items.length / Math.max(max, 1)} * var(--bar, 2.5rem))` }}>
      {SEVERITIES.map((s) => {
        const n = items.filter((i) => i.severity === s.id).length
        return n > 0 && <span key={s.id} className={cn("min-h-0 basis-0", FILL[s.id])} style={{ flexGrow: n }} />
      })}
    </span>
  )
}
