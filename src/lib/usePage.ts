import { BriefcaseBusiness, CalendarDays, ChartNoAxesColumn, FolderGit2, MessageSquareQuote, ScrollText, ShieldAlert, type LucideIcon } from "lucide-react"
import { useCallback, useEffect, useState } from "react"

export type Page = "incidents" | "advisories" | "projects" | "papers" | "opinions" | "jobs" | "summary"
export type TrendPage = Exclude<Page, "incidents" | "summary">
export const PAGES: { id: Page; label: string; icon: LucideIcon }[] = [
  { id: "incidents", label: "사고", icon: CalendarDays },
  { id: "advisories", label: "대응", icon: ShieldAlert },
  { id: "projects", label: "프로젝트", icon: FolderGit2 },
  { id: "papers", label: "논문", icon: ScrollText },
  { id: "opinions", label: "의견", icon: MessageSquareQuote },
  { id: "jobs", label: "채용", icon: BriefcaseBusiness },
  { id: "summary", label: "요약", icon: ChartNoAxesColumn },
]
/** 휴대폰에서 '동향' 탭 하나로 묶는 메뉴 */
export const TREND_PAGES: Page[] = ["projects", "papers", "opinions"]
const read = (): Page => PAGES.find((p) => p.id === new URLSearchParams(location.search).get("p"))?.id ?? "incidents"

/** 메뉴를 옮길 때 보던 주소를 기억해 두었다가 돌아오면 그대로 연다 */
const last: Partial<Record<Page, string>> = {}

export function usePage() {
  const [page, setPage] = useState(read)
  useEffect(() => {
    const back = () => setPage(read())
    addEventListener("popstate", back)
    return () => removeEventListener("popstate", back)
  }, [])
  /** search: 기억해 둔 주소 대신 열 주소 */
  const go = useCallback((next: Page, search?: string) => {
    const now = read()
    if (next === now) return
    last[now] = location.search
    history.pushState(null, "", search ?? (last[next] || (next === "incidents" ? location.pathname : `?p=${next}`)))
    setPage(next)
    scrollTo(0, 0)
  }, [])
  return [page, go] as const
}
