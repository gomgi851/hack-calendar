import { ToggleGroup } from "radix-ui"
import { cn } from "@/lib/utils"

/** 하나만 고르는 가로 버튼 */
export function Segments<T extends string>({ label, value, items, onChange, className }: {
  label: string; value: T; items: { id: T; label: string }[]; onChange: (v: T) => void; className?: string
}) {
  return (
    <ToggleGroup.Root type="single" value={value} onValueChange={(v) => v && onChange(v as T)} aria-label={label} className={cn("flex rounded-lg bg-paper p-1 sm:self-start", className)}>
      {items.map((i) => (
        <ToggleGroup.Item key={i.id} value={i.id} className="h-10 flex-1 rounded-md px-5 text-[15px] font-semibold whitespace-nowrap text-soft hover:text-ink data-[state=on]:bg-ink data-[state=on]:text-paper">{i.label}</ToggleGroup.Item>
      ))}
    </ToggleGroup.Root>
  )
}
