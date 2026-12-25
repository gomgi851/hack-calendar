import { ChevronDown, LayoutGrid, type LucideIcon } from "lucide-react"
import { Popover } from "radix-ui"
import type { AttackType, CategoryId } from "@/types"
import { ATTACKS, CATEGORIES } from "@/lib/meta"
import { SEVERITIES, TAG, type Severity } from "@/lib/severity"
import { cn } from "@/lib/utils"

interface Props {
  cats: CategoryId[]
  attacks: AttackType[]
  levels: Severity[]
  catCount: Map<CategoryId, number>
  attackCount: Map<AttackType, number>
  levelCount: Map<Severity, number>
  total: number
  onCats: (c: CategoryId[]) => void
  onAttacks: (a: AttackType[]) => void
  onLevels: (l: Severity[]) => void
}
export const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v])

/** 넓은 화면은 왼쪽 세로줄, 태블릿은 달력 위 버튼 줄. 휴대폰은 FilterSheet */
export function Filters(p: Props) {
  const attacks = ATTACKS.map((a) => (
    <FilterItem key={a.id} row icon={a.icon} label={a.label} count={p.attackCount.get(a.id) ?? 0} on={p.attacks.includes(a.id)} onClick={() => p.onAttacks(toggle(p.attacks, a.id))} />
  ))
  return (
    <div className="flex flex-col gap-2 max-sm:hidden xl:gap-4 xl:overflow-y-auto">
      <div role="group" aria-label="분야" className="-mx-3 flex gap-1 overflow-x-auto px-3 [scrollbar-width:none] md:mx-0 md:grid md:grid-cols-8 md:px-0 xl:flex xl:flex-col xl:gap-0.5">
        <FilterItem icon={LayoutGrid} label="전체" count={p.total} on={!p.cats.length} onClick={() => p.onCats([])} />
        {CATEGORIES.map((c) => (
          <FilterItem key={c.id} icon={c.icon} label={c.label} count={p.catCount.get(c.id) ?? 0} on={p.cats.includes(c.id)} onClick={() => p.onCats(toggle(p.cats, c.id))} />
        ))}
      </div>
      <div className="flex gap-1 xl:flex-col xl:gap-4 xl:border-t xl:pt-4">
        <div role="group" aria-label="심각도" className="grid flex-1 grid-cols-3 gap-1 xl:flex xl:flex-none xl:flex-col xl:gap-0.5">
          {SEVERITIES.map((l) => (
            <FilterItem key={l.id} row icon={l.icon} tag={TAG[l.id]} label={l.label} count={p.levelCount.get(l.id) ?? 0} on={p.levels.includes(l.id)} onClick={() => p.onLevels(toggle(p.levels, l.id))} />
          ))}
        </div>
        {/* 가끔 쓰므로 접어 둔다. 이미 고른 것이 있으면 펼쳐진 채로 연다 */}
        <details className="hidden border-t pt-4 xl:block" open={p.attacks.length > 0 || undefined}>
          <summary className="flex h-10 cursor-pointer list-none items-center rounded-lg px-2.5 text-[15px] font-semibold text-soft hover:bg-paper hover:text-ink [&::-webkit-details-marker]:hidden">공격 유형<ChevronDown className="ml-auto size-5 transition-transform [details[open]>summary>&]:rotate-180" aria-hidden /></summary>
          <div role="group" aria-label="공격 유형" className="mt-0.5 flex flex-col gap-0.5">{attacks}</div>
        </details>
        <Popover.Root>
          <Popover.Trigger className={cn("flex h-11 shrink-0 items-center gap-1 rounded-lg bg-paper px-3 text-[15px] font-semibold whitespace-nowrap xl:hidden", p.attacks.length > 0 && "bg-ink text-paper")}>
            공격 유형<ChevronDown className="size-4" aria-hidden />
          </Popover.Trigger>
          <Popover.Portal>
            <Popover.Content align="end" sideOffset={6} collisionPadding={12} className="z-50 flex w-52 flex-col gap-0.5 rounded-xl border bg-paper p-1.5 text-ink shadow-xl">{attacks}</Popover.Content>
          </Popover.Portal>
        </Popover.Root>
      </div>
    </div>
  )
}

/** 아이콘, 이름, 건수. row 는 한 줄로 눕힌 모양 */
export function FilterItem({ icon: Icon, label, count, on, onClick, tag, row }: {
  icon: LucideIcon; label: string; count: number; on: boolean; onClick: () => void; tag?: string; row?: boolean
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        "flex min-w-0 items-center rounded-lg bg-paper px-2.5 font-semibold whitespace-nowrap transition-colors xl:h-10 xl:flex-row xl:justify-start xl:gap-2.5 xl:bg-transparent xl:text-[15px]",
        row ? "h-11 shrink-0 gap-2 text-[15px] max-sm:gap-1.5 max-sm:px-2" : "h-11 shrink-0 gap-1.5 text-[15px] md:h-[52px] md:flex-col md:justify-center md:gap-1 md:text-[13px]",
        on ? "bg-ink text-paper xl:bg-ink" : "hover:bg-shade xl:hover:bg-paper",
        !count && !on && "opacity-40",
      )}
    >
      {tag ? <span className={cn("grid size-6 shrink-0 place-items-center rounded-md max-[380px]:hidden", tag)}><Icon className="size-4" aria-hidden /></span>
        : <Icon className={cn("size-5 shrink-0", !row && "max-xl:hidden")} aria-hidden />}
      <span className={cn("truncate", !row && "md:max-xl:order-last")}>{label}</span>
      <span className={cn("font-bold xl:ml-auto xl:text-[15px]", row ? "ml-auto" : "leading-none md:text-lg")}>{count}</span>
    </button>
  )
}
