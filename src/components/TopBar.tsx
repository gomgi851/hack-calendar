import { CalendarDays, CalendarPlus, Download, List, Moon, Search, Sun, X } from "lucide-react"
import { Popover, ToggleGroup } from "radix-ui"
import { useEffect, useRef, useState } from "react"
import type { View } from "@/lib/useAppState"
import { Button } from "./ui/button"

const VIEWS = [
  { id: "month", label: "달력", icon: CalendarDays },
  { id: "list", label: "목록", icon: List },
] as const

export function TopBar({ view, onView, q, onSearch, onHome }: {
  view: View; onView: (v: View) => void; q: string; onSearch: (q: string) => void; onHome: () => void
}) {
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
    <header className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
      <h1 className="mr-auto sm:mr-2 xl:w-[164px]">
        <button type="button" onClick={onHome} className="rounded-md text-xl font-black tracking-tight">해킹 달력</button>
      </h1>
      <label className="relative order-last w-full min-w-0 sm:order-none sm:w-auto sm:flex-1 xl:max-w-md">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-[18px] -translate-y-1/2 text-soft" aria-hidden />
        <input
          ref={input}
          type="search"
          value={q}
          onChange={(e) => onSearch(e.target.value)}
          onKeyDown={(e) => e.key === "Escape" && onSearch("")}
          placeholder="기관 검색"
          aria-label="기관 검색"
          className="h-11 w-full rounded-lg bg-paper pr-10 pl-10 text-base placeholder:text-soft [&::-webkit-search-cancel-button]:hidden"
        />
        {q && (
          <button type="button" aria-label="검색 지우기" onClick={() => { onSearch(""); input.current?.focus() }} className="absolute top-0 right-0 grid size-11 place-items-center text-soft hover:text-ink">
            <X className="size-[18px]" />
          </button>
        )}
      </label>
      <ToggleGroup.Root type="single" value={view} onValueChange={(v) => v && onView(v as View)} aria-label="보기" className="flex rounded-lg bg-paper p-1 xl:ml-auto">
        {VIEWS.map((v) => (
          <ToggleGroup.Item key={v.id} value={v.id} className="flex h-9 items-center gap-1.5 rounded-md px-3 text-[15px] font-semibold whitespace-nowrap text-soft hover:text-ink data-[state=on]:bg-ink data-[state=on]:text-paper">
            <v.icon className="size-[18px] max-[400px]:hidden" aria-hidden />{v.label}
          </ToggleGroup.Item>
        ))}
      </ToggleGroup.Root>
      <div className="flex">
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
