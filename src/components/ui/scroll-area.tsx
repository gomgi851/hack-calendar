// shadcn/ui (MIT) scroll-area. 부모가 max-height 만 가져도 스크롤되게 고쳤다
import { ScrollArea as Primitive } from "radix-ui"
import type { ComponentProps, Ref } from "react"
import { cn } from "@/lib/utils"

export function ScrollArea({ className, children, viewportRef, ...props }: ComponentProps<typeof Primitive.Root> & { viewportRef?: Ref<HTMLDivElement> }) {
  return (
    <Primitive.Root className={cn("relative flex min-h-0 flex-col", className)} {...props}>
      <Primitive.Viewport ref={viewportRef} className="min-h-0 w-full flex-1 overscroll-contain rounded-[inherit] [&>div]:!block">{children}</Primitive.Viewport>
      <Primitive.Scrollbar orientation="vertical" className="flex h-full w-2.5 touch-none p-0.5 select-none">
        <Primitive.Thumb className="relative flex-1 rounded-full bg-soft/50" />
      </Primitive.Scrollbar>
    </Primitive.Root>
  )
}
