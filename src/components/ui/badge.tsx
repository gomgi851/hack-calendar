// shadcn/ui (MIT) badge 구조. 심각도 세 단계를 variant 로 둔다
import { severityOf, TAG, type Severity } from "@/lib/severity"
import { cn } from "@/lib/utils"

export function SeverityBadge({ level, className }: { level?: Severity; className?: string }) {
  return <span className={cn("inline-flex h-[22px] w-10 shrink-0 items-center justify-center rounded-md text-xs font-bold", level && TAG[level], className)}>{level && severityOf(level).label}</span>
}
