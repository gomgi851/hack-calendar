import { ChevronDown } from "lucide-react"
import { useState } from "react"
import { Button } from "./button"

/** 앞의 몇 개만 보이고, 누르면 나머지가 열린다 */
export function More<T>({ items, first, unit = "개", all: open = false, className, children }: { items: T[]; first: number; all?: boolean; unit?: string; className?: string; children: (i: T) => React.ReactNode }) {
  const [opened, setAll] = useState(false)
  const all = opened || open
  const rest = items.length - first
  return (
    <>
      <ul className={className}>{(all ? items : items.slice(0, first)).map(children)}</ul>
      {rest > 0 && !all && <Button className="-ml-2 px-2 text-soft" onClick={() => setAll(true)}>{rest}{unit} 더<ChevronDown className="size-4" aria-hidden /></Button>}
    </>
  )
}
