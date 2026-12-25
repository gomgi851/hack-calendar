import { CalendarDays, CalendarPlus, ChevronLeft, ChevronRight, Download, Grid3x3, List, Moon, Search, Sun, X } from "lucide-react"
import { Popover, ToggleGroup } from "radix-ui"
import { useEffect, useRef, useState } from "react"
import { Button } from "./ui/button"
import type { View } from "@/lib/useAppState"

const VIEWS = [
  { id: "month", label: "월", icon: CalendarDays },
  { id: "year", label: "연", icon: Grid3x3 },
  { id: "list", label: "목록", icon: List },
] as const

interface Props {
  title: string
  count: number
  unit: string
  canPrev: boolean
  canNext: boolean
  onStep: (n: number) => void
  onToday: () => void
  view: View
  onView: (v: View) => void
  q: string
  onSearch: (q: string) => void
}

export function Header(p: Props) {
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "/" && !(e.target instanceof HTMLInputElement)) {
        e.preventDefault()
        input.current?.focus()
      }
    }
    addEventListener("keydown", onKey)
    return () => removeEventListener("keydown", onKey)
  }, [])

  return (
    <header className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <div className="flex items-center">
        <Button size="icon" aria-label={`이전 ${p.unit}`} title={`이전 ${p.unit}`} disabled={!p.canPrev} onClick={() => p.onStep(-1)}>
          <ChevronLeft className="size-7" />
        </Button>
        <h1 aria-live="polite" className="min-w-[9.6em] text-center text-[22px] leading-none font-extrabold tracking-tight sm:text-[28px]">
          {p.title}
          <span className="ml-2 text-base font-bold text-soft sm:text-lg">{p.count}건</span>
        </h1>
        <Button size="icon" aria-label={`다음 ${p.unit}`} title={`다음 ${p.unit}`} disabled={!p.canNext} onClick={() => p.onStep(1)}>
          <ChevronRight className="size-7" />
        </Button>
      </div>
      <Button variant="paper" onClick={p.onToday}>오늘</Button>

      <div className="order-last flex w-full items-center gap-2 lg:order-none lg:ml-auto lg:w-auto">
        <ToggleGroup.Root
          type="single"
          value={p.view}
          onValueChange={(v) => v && p.onView(v as View)}
          aria-label="보기"
          className="flex rounded-lg bg-paper p-1"
        >
          {VIEWS.map((v) => (
            <ToggleGroup.Item
              key={v.id}
              value={v.id}
              className="flex h-9 items-center gap-1.5 rounded-md px-2.5 text-[15px] font-semibold whitespace-nowrap text-soft transition-colors hover:text-ink data-[state=on]:bg-ink data-[state=on]:text-paper sm:px-3"
            >
              <v.icon className="size-[18px] max-[400px]:hidden" aria-hidden />
              {v.label}
            </ToggleGroup.Item>
          ))}
        </ToggleGroup.Root>
        <label className="relative min-w-0 flex-1 lg:w-60 lg:flex-none">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-[18px] -translate-y-1/2 text-soft" aria-hidden />
          <input
            ref={input}
            type="search"
            value={p.q}
            onChange={(e) => p.onSearch(e.target.value)}
            onKeyDown={(e) => e.key === "Escape" && p.onSearch("")}
            placeholder="기관 검색"
            aria-label="기관 검색"
            className="h-11 w-full rounded-lg bg-paper pr-10 pl-10 text-base placeholder:text-soft [&::-webkit-search-cancel-button]:hidden"
          />
          {p.q && (
            <button type="button" aria-label="검색 지우기" onClick={() => { p.onSearch(""); input.current?.focus() }} className="absolute top-0 right-0 grid size-11 place-items-center text-soft hover:text-ink">
              <X className="size-[18px]" />
            </button>
          )}
        </label>
      </div>

      <div className="ml-auto flex lg:ml-0">
        <Subscribe />
        <ThemeButton />
      </div>
    </header>
  )
}

function Subscribe() {
  const url = new URL(`${import.meta.env.BASE_URL}calendar.ics`, location.origin).href
  const webcal = url.replace(/^https?:/, "webcal:")
  const row = "w-full justify-start"
  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <Button size="icon" aria-label="내 캘린더에 추가" title="내 캘린더에 추가"><CalendarPlus className="size-[22px]" /></Button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content align="end" sideOffset={6} collisionPadding={12} className="z-50 w-56 rounded-xl border bg-paper p-1.5 text-ink shadow-xl">
          <Button asChild className={row}>
            <a href={`https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal)}`} target="_blank" rel="noreferrer"><CalendarPlus className="size-5" />구글 캘린더</a>
          </Button>
          <Button asChild className={row}><a href={webcal}><CalendarPlus className="size-5" />애플·아웃룩</a></Button>
          <Button asChild className={row}><a href={url} download="해킹달력.ics"><Download className="size-5" />파일 받기</a></Button>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}

function ThemeButton() {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains("dark"))
  const label = dark ? "밝게" : "어둡게"
  return (
    <Button
      size="icon"
      aria-label={label}
      title={label}
      onClick={() => {
        document.documentElement.classList.toggle("dark", !dark)
        try { localStorage.setItem("theme", dark ? "light" : "dark") } catch { /* 저장 불가 환경 */ }
        setDark(!dark)
      }}
    >
      {dark ? <Sun className="size-[22px]" /> : <Moon className="size-[22px]" />}
    </Button>
  )
}
