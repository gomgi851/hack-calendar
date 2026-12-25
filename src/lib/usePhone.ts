import { useSyncExternalStore } from "react"

const query = matchMedia("(max-width: 639.98px)")
/** Tailwind 의 max-sm 과 같은 폭 */
export const usePhone = () =>
  useSyncExternalStore((on) => { query.addEventListener("change", on); return () => query.removeEventListener("change", on) }, () => query.matches)
