import { SlidersHorizontal, X } from "lucide-react"
import { Dialog } from "radix-ui"
import { cn } from "@/lib/utils"
import { FilterItem } from "./Filters"
import { Button } from "./ui/button"

export interface FilterGroup {
  label: string
  items: { id: string; label: string; icon: React.ComponentProps<typeof FilterItem>["icon"]; count: number; on: boolean; toggle: () => void; tag?: string }[]
}

/** 휴대폰의 필터: 버튼 하나를 누르면 아래에서 올라온다 */
export function FilterSheet({ groups, total, onReset }: { groups: FilterGroup[]; total: number; onReset: () => void }) {
  const picked = groups.flatMap((g) => g.items).filter((i) => i.on).length
  return (
    <Dialog.Root>
      <Dialog.Trigger asChild>
        <Button size={picked ? "md" : "icon"} aria-label={picked ? `필터 ${picked}개 켜짐` : "필터"} className={cn("sm:hidden", picked > 0 && "bg-ink text-paper hover:bg-ink")}><SlidersHorizontal className="size-6" aria-hidden />{picked > 0 && picked}</Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/55 data-[state=closed]:animate-out data-[state=closed]:fade-out data-[state=open]:animate-in data-[state=open]:fade-in" />
        <Dialog.Content aria-describedby={undefined} className="fixed inset-x-0 bottom-0 z-50 flex max-h-[85dvh] flex-col rounded-t-2xl bg-desk text-ink outline-none data-[state=closed]:animate-out data-[state=closed]:slide-out-to-bottom data-[state=open]:animate-in data-[state=open]:slide-in-from-bottom data-[state=open]:duration-300">
          <div className="flex items-center py-2 pr-2 pl-5">
            <Dialog.Title className="mr-auto text-lg font-extrabold">필터</Dialog.Title>
            {picked > 0 && <Button onClick={onReset}>초기화</Button>}
            <Dialog.Close asChild><Button size="icon" aria-label="닫기"><X className="size-[22px]" /></Button></Dialog.Close>
          </div>
          <div className="flex flex-col gap-7 overflow-y-auto overscroll-contain px-5 pt-2 pb-6">
            {groups.map((g) => (
              <div key={g.label} role="group" aria-label={g.label}>
                <h3 className="mb-2.5 text-sm font-bold text-soft">{g.label}</h3>
                <div className="flex flex-wrap gap-2">
                  {g.items.map((i) => <FilterItem key={i.id} row icon={i.icon} label={i.label} count={i.count} tag={i.tag} on={i.on} onClick={i.toggle} />)}
                </div>
              </div>
            ))}
          </div>
          <div className="px-5 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
            <Dialog.Close asChild><Button variant="solid" className="h-12 w-full text-base">{total}건 보기</Button></Dialog.Close>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
