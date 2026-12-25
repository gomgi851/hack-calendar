import { CalendarDays, CalendarPlus, Download, List, Moon, Search, Sun, X } from "lucide-react"
import { Popover, ToggleGroup } from "radix-ui"
import { useEffect, useRef, useState } from "react"
import { PAGES, type Page } from "@/lib/usePage"
import { cn } from "@/lib/utils"
import type { View } from "@/lib/useAppState"
import { Button } from "./ui/button"

const VIEWS = [
  { id: "month", label: "달력", icon: CalendarDays },
  { id: "list", label: "목록", icon: List },
] as const

const HINT: Record<Page, string> = {
  incidents: "기관 검색",
  advisories: "취약점·CVE·제품 검색",
  projects: "프로젝트 검색",
  papers: "논문 검색",
  opinions: "의견 검색",
  jobs: "채용·기업·기술 검색",
}

export function TopBar({ page, onPage, q, onSearch, onHome, children }: {
  page: Page; onPage: (p: Page) => void; q: string; onSearch: (q: string) => void; onHome: () => void
  /** 화면마다 다른 오른쪽 버튼 */
  children?: React.ReactNode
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
    <header className="flex flex-wrap items-center gap-x-2 gap-y-3 lg:flex-nowrap">
      <h1 className="mr-auto sm:mr-3 xl:mr-0 xl:w-[172px] 2xl:w-[204px]">
        <button type="button" onClick={onHome} className="rounded-md text-xl font-black tracking-tight">해킹 달력</button>
      </h1>
      {/* 좁은 화면에서는 아래쪽 탭이 된다 */}
      <nav aria-label="메뉴" className="z-40 flex max-sm:fixed max-sm:inset-x-0 max-sm:bottom-0 max-sm:border-t max-sm:bg-paper max-sm:pb-[env(safe-area-inset-bottom)] sm:mr-auto sm:gap-0.5 lg:mr-4">
        {PAGES.map((p) => (
          <button
            key={p.id} type="button" aria-current={p.id === page ? "page" : undefined} onClick={() => onPage(p.id)}
            className={cn(
              "flex items-center justify-center font-bold whitespace-nowrap transition-colors max-sm:h-14 max-sm:flex-1 max-sm:flex-col max-sm:gap-1 max-sm:text-xs sm:h-11 sm:rounded-lg sm:px-3 sm:text-base",
              p.id === page ? "text-ink sm:bg-paper max-sm:text-alert" : "text-soft hover:text-ink",
            )}
          >
            <p.icon className="size-[22px] sm:hidden" aria-hidden />{p.label}
          </button>
        ))}
      </nav>
      <label className="relative order-last w-full min-w-0 lg:order-none lg:w-auto lg:flex-1 xl:max-w-md">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-[18px] -translate-y-1/2 text-soft" aria-hidden />
        <input
          ref={input}
          type="search"
          value={q}
          onChange={(e) => onSearch(e.target.value)}
          onKeyDown={(e) => e.key === "Escape" && onSearch("")}
          placeholder={HINT[page]}
          aria-label={HINT[page]}
          className="h-11 w-full rounded-lg bg-paper pr-10 pl-10 text-base placeholder:text-soft [&::-webkit-search-cancel-button]:hidden"
        />
        {q && (
          <button type="button" aria-label="검색 지우기" onClick={() => { onSearch(""); input.current?.focus() }} className="absolute top-0 right-0 grid size-11 place-items-center text-soft hover:text-ink">
            <X className="size-[18px]" />
          </button>
        )}
      </label>
      <div className="flex items-center gap-2 lg:ml-auto">
        {children}
        <ThemeButton />
      </div>
    </header>
  )
}

/** '사고' 화면의 버튼: 달력과 목록, 내 캘린더에 추가 */
export function CalendarTools({ view, onView }: { view: View; onView: (v: View) => void }) {
  return (
    <>
      <ToggleGroup.Root type="single" value={view} onValueChange={(v) => v && onView(v as View)} aria-label="보기" className="flex rounded-lg bg-paper p-1">
        {VIEWS.map((v) => (
          <ToggleGroup.Item key={v.id} value={v.id} className="flex h-9 items-center gap-1.5 rounded-md px-3 text-[15px] font-semibold whitespace-nowrap text-soft hover:text-ink data-[state=on]:bg-ink data-[state=on]:text-paper">
            <v.icon className="size-[18px] max-[400px]:hidden" aria-hidden />{v.label}
          </ToggleGroup.Item>
        ))}
      </ToggleGroup.Root>
      <Subscribe />
    </>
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
