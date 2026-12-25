import { LayoutGrid } from "lucide-react"
import type { AttackType, CategoryId } from "@/types"
import { ATTACKS, CATEGORIES, fill, iconColor } from "@/lib/meta"
import { SEVERITIES, weight, type Severity } from "@/lib/severity"
import { cn } from "@/lib/utils"

interface Props {
  cats: CategoryId[]
  attacks: AttackType[]
  levels: Severity[]
  levelCount: Map<Severity, number>
  catCount: Map<CategoryId, number>
  attackCount: Map<AttackType, number>
  total: number
  onCats: (c: CategoryId[]) => void
  onAttacks: (a: AttackType[]) => void
  onLevels: (l: Severity[]) => void
}
const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v])

export function Filters(p: Props) {
  return (
    <div className="flex flex-col gap-2 xl:flex-row xl:items-stretch xl:gap-4">
      <div role="group" aria-label="분야" className="grid grid-cols-4 gap-1.5 md:grid-cols-8 xl:flex-1">
        <CategoryButton label="전체" count={p.total} on={!p.cats.length} color="var(--ink)" onClick={() => p.onCats([])}
          icon={<LayoutGrid className="size-5" aria-hidden />} invert />
        {CATEGORIES.map((c) => (
          <CategoryButton
            key={c.id}
            label={c.label}
            count={p.catCount.get(c.id) ?? 0}
            on={p.cats.includes(c.id)}
            color={fill(c.id)}
            onClick={() => p.onCats(toggle(p.cats, c.id))}
            icon={<c.icon className="size-5" style={p.cats.includes(c.id) ? undefined : { color: iconColor(c.id) }} aria-hidden />}
          />
        ))}
      </div>
      <div className="grid gap-2 md:grid-cols-[3fr_5fr] xl:flex xl:gap-4">
      <div role="group" aria-label="심각도" className="grid grid-cols-3 gap-1.5 xl:flex">
        {SEVERITIES.map((l) => {
          const on = p.levels.includes(l.id)
          const n = p.levelCount.get(l.id) ?? 0
          return (
            <button
              key={l.id}
              type="button"
              aria-pressed={on}
              onClick={() => p.onLevels(toggle(p.levels, l.id))}
              className={cn(
                "flex h-11 items-center justify-center gap-1.5 rounded-lg border-2 border-transparent bg-paper text-[13px] font-semibold whitespace-nowrap transition-colors hover:bg-shade xl:h-14 xl:w-16 xl:flex-col xl:gap-0.5",
                on && "border-ink",
                !n && !on && "opacity-45",
              )}
            >
              <span className="flex items-center gap-1.5">
                <span className={cn("grid size-6 place-items-center rounded-[5px] border-[1.5px]", l.id === "major" && "dark:!text-paper")} style={weight(l.id, "var(--ink)", "var(--ink)")}><l.icon className="size-4" aria-hidden /></span>
                <span className="text-[15px] font-bold">{n}</span>
              </span>
              {l.label}
            </button>
          )
        })}
      </div>
      <div role="group" aria-label="공격 유형" className="grid grid-cols-5 gap-1.5 xl:flex">
        {ATTACKS.map((a) => {
          const on = p.attacks.includes(a.id)
          return (
            <button
              key={a.id}
              type="button"
              aria-pressed={on}
              onClick={() => p.onAttacks(toggle(p.attacks, a.id))}
              className={cn(
                "flex h-11 items-center justify-center gap-1.5 rounded-lg border-2 border-transparent text-[13px] font-semibold whitespace-nowrap text-soft transition-colors hover:text-ink sm:text-sm xl:h-14 xl:flex-col xl:gap-0.5 xl:px-1.5 xl:text-[13px]",
                on && "border-ink bg-paper text-ink",
                !p.attackCount.get(a.id) && !on && "opacity-45",
              )}
            >
              <a.icon className="size-[18px] max-sm:hidden" aria-hidden />
              {a.label}
            </button>
          )
        })}
      </div>
      </div>
    </div>
  )
}

function CategoryButton({ label, count, on, color, icon, onClick, invert }: {
  label: string; count: number; on: boolean; color: string; icon: React.ReactNode; onClick: () => void; invert?: boolean
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      style={on ? { background: color } : undefined}
      className={cn(
        "flex h-14 min-w-0 flex-col items-center justify-center gap-0.5 rounded-lg bg-paper px-1 transition-colors hover:bg-shade",
        on && (invert ? "text-paper" : "text-white"),
        !count && !on && "opacity-45",
      )}
    >
      <span className="flex items-center gap-1.5">{icon}<span className="text-[15px] font-bold">{count}</span></span>
      <span className="text-[13px] leading-tight font-semibold whitespace-nowrap max-[360px]:text-[11px]">{label}</span>
    </button>
  )
}
