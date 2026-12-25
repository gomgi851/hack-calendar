// shadcn/ui (MIT) 의 button 구조를 따른다
import { cva, type VariantProps } from "class-variance-authority"
import type { ComponentProps } from "react"
import { Slot } from "radix-ui"
import { cn } from "@/lib/utils"

const button = cva(
  "inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg font-semibold whitespace-nowrap transition-colors disabled:pointer-events-none disabled:opacity-30 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        plain: "hover:bg-shade",
        paper: "bg-paper hover:bg-shade",
        solid: "bg-ink text-paper hover:opacity-85",
        shade: "bg-shade hover:brightness-95 dark:hover:brightness-125",
        line: "border bg-paper hover:bg-shade",
      },
      size: { md: "h-11 px-3.5 text-[15px]", icon: "size-11" },
    },
    defaultVariants: { variant: "plain", size: "md" },
  },
)

export function Button({
  className, variant, size, asChild, ...props
}: ComponentProps<"button"> & VariantProps<typeof button> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : "button"
  return <Comp {...(asChild ? {} : { type: "button" as const })} className={cn(button({ variant, size }), className)} {...props} />
}
