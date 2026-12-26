import { CalendarDays, CalendarPlus, Download, List, Moon, Newspaper, Search, Sun, X } from "lucide-react"
import { Popover, ToggleGroup } from "radix-ui"
import { useEffect, useRef, useState } from "react"
import { flushSync } from "react-dom"
import { PAGES, TREND_PAGES, type Page } from "@/lib/usePage"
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
  summary: "",
}

export function TopBar({ page, onPage, q, onSearch, onHome, filter, children }: {
  page: Page; onPage: (p: Page) => void; q: string; onSearch: (q: string) => void; onHome: () => void
  /** 휴대폰의 필터 버튼 */
  filter?: React.ReactNode
  /** 화면마다 다른 오른쪽 버튼. 휴대폰에는 없다 */
  children?: React.ReactNode
}) {
  const input = useRef<HTMLInputElement>(null)
  /** 휴대폰에서 검색 칸을 폈는지 */
  const [searching, setSearching] = useState(false)
  const trends = TREND_PAGES.includes(page)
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
    <header className="flex min-h-11 flex-wrap items-center gap-x-2 gap-y-4 lg:flex-nowrap">
      <h1 className="mr-auto text-xl font-black tracking-tight sm:mr-3 xl:mr-0 xl:w-[172px] 2xl:w-[204px]">
        <button type="button" onClick={onHome} className="rounded-md">해킹 달력</button>
      </h1>
      {/* 좁은 화면에서는 아래쪽 탭이 된다 */}
      {/* 떠 있는 메뉴 둘레로 글이 비치지 않게 바탕색으로 흐린다 */}
      <div aria-hidden className="pointer-events-none fixed inset-x-0 bottom-0 z-40 h-[calc(6.5rem+env(safe-area-inset-bottom))] bg-linear-to-t from-desk from-45% to-transparent sm:hidden" />
      <nav aria-label="메뉴" className="z-40 flex max-sm:fixed max-sm:inset-x-4 max-sm:bottom-[max(0.75rem,env(safe-area-inset-bottom))] max-sm:rounded-3xl max-sm:border max-sm:bg-paper max-sm:px-1 max-sm:shadow-[0_8px_24px_rgb(0_0_0/0.18)] sm:mr-auto sm:gap-0.5 lg:mr-4">
        {/* 휴대폰은 다섯 개만: 프로젝트·논문·의견을 '동향'으로 묶는다 */}
        <PhoneTab id="incidents" page={page} onPage={onPage} />
        <PhoneTab id="advisories" page={page} onPage={onPage} />
        <button type="button" aria-current={trends ? "page" : undefined} onClick={() => !trends && onPage("projects")} className={cn(TAB, trends ? "text-alert" : "text-soft")}><Newspaper className="size-6" aria-hidden />동향</button>
        <PhoneTab id="jobs" page={page} onPage={onPage} />
        <PhoneTab id="summary" page={page} onPage={onPage} />
        {PAGES.map((p) => (
          <button
            key={p.id} type="button" aria-current={p.id === page ? "page" : undefined} onClick={() => onPage(p.id)}
            className={cn(
              "flex h-11 items-center justify-center rounded-lg px-3 text-base font-bold whitespace-nowrap transition-colors max-sm:hidden",
              p.id === page ? "bg-paper text-ink" : "text-soft hover:text-ink",
            )}
          >
            {p.label}
          </button>
        ))}
      </nav>
      {HINT[page] && <label className={cn("relative order-last w-full min-w-0 lg:order-none lg:w-auto lg:flex-1 xl:max-w-md", !searching && !q && "max-sm:hidden")}>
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
          <button type="button" aria-label="검색 지우기" onClick={() => { onSearch(""); input.current?.focus() }} className="absolute top-0 right-0 grid size-11 place-items-center text-soft hover:text-ink max-sm:hidden">
            <X className="size-[18px]" />
          </button>
        )}
      </label>}
      <div className="flex items-center gap-2 lg:ml-auto">
        {HINT[page] && <Button size="icon" aria-label={searching || q ? "검색 닫기" : "검색"} className="sm:hidden" onClick={() => {
          if (searching || q) { onSearch(""); setSearching(false) }
          else { flushSync(() => setSearching(true)); input.current?.focus() }
        }}>{searching || q ? <X className="size-6" /> : <Search className="size-6" />}</Button>}
        {filter}
        <div className="flex items-center gap-2 max-sm:hidden">{children}<ThemeButton /></div>
      </div>
    </header>
  )
}

const TAB = "flex h-16 flex-1 flex-col items-center justify-center gap-1 text-[13px] font-bold sm:hidden"

function PhoneTab({ id, page, onPage }: { id: Page; page: Page; onPage: (p: Page) => void }) {
  const p = PAGES.find((x) => x.id === id)!
  return <button type="button" aria-current={id === page ? "page" : undefined} onClick={() => onPage(id)} className={cn(TAB, id === page ? "text-alert" : "text-soft")}><p.icon className="size-6" aria-hidden />{p.label}</button>
}

/** '사고' 화면의 버튼: 달력과 목록, 내 캘린더에 추가 */
export function CalendarTools({ view, onView }: { view: View; onView: (v: View) => void }) {
  return (
    <>
      <ToggleGroup.Root type="single" value={view} onValueChange={(v) => v && onView(v as View)} aria-label="보기" className="flex rounded-lg bg-paper p-1">
        {VIEWS.map((v) => (
          <ToggleGroup.Item key={v.id} value={v.id} className="flex h-9 items-center gap-1.5 rounded-md px-3 text-[15px] font-semibold whitespace-nowrap text-soft hover:text-ink data-[state=on]:bg-ink data-[state=on]:text-paper">
            <v.icon className="size-[18px]" aria-hidden />{v.label}
          </ToggleGroup.Item>
        ))}
      </ToggleGroup.Root>
      <Subscribe />
    </>
  )
}

export function Subscribe({ label }: { label?: boolean }) {
  const url = new URL(`${import.meta.env.BASE_URL}calendar.ics`, location.origin).href
  const webcal = url.replace(/^https?:/, "webcal:")
  const row = "w-full justify-start"
  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        {label ? <Button variant="paper"><CalendarPlus className="size-5" />내 캘린더에 추가</Button>
          : <Button size="icon" aria-label="내 캘린더에 추가" title="내 캘린더에 추가"><CalendarPlus className="size-[22px]" /></Button>}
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

export function ThemeButton({ text }: { text?: boolean }) {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains("dark"))
  const label = dark ? "밝게" : "어둡게"
  return (
    <Button
      variant={text ? "paper" : "plain"}
      size={text ? "md" : "icon"}
      aria-label={label}
      title={label}
      onClick={() => {
        document.documentElement.classList.toggle("dark", !dark)
        try { localStorage.setItem("theme", dark ? "light" : "dark") } catch { /* 저장 불가 환경 */ }
        setDark(!dark)
      }}
    >
      {dark ? <Sun className="size-[22px]" /> : <Moon className="size-[22px]" />}{text && label}
    </Button>
  )
}
