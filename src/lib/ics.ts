import type { Incident } from "../types"

const esc = (s: string) => s.replace(/[\\;,]/g, "\\$&").replace(/\r?\n/g, "\\n")

/** RFC 5545: 한 줄은 75바이트까지 */
function fold(line: string) {
  const out: string[] = []
  let cur = ""
  let size = 0
  for (const ch of line) {
    const n = new TextEncoder().encode(ch).length
    if (size + n > 74) {
      out.push(cur)
      cur = " "
      size = 1
    }
    cur += ch
    size += n
  }
  return [...out, cur].join("\r\n")
}

export function toICS(incidents: Incident[], siteUrl: string) {
  const lines = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//hack-calendar//KO", "CALSCALE:GREGORIAN",
    "X-WR-CALNAME:해킹 달력", "X-WR-TIMEZONE:Asia/Seoul", "REFRESH-INTERVAL;VALUE=DURATION:PT12H",
  ]
  for (const i of incidents) {
    const day = i.date.replaceAll("-", "")
    const next = new Date(`${i.date}T00:00:00Z`)
    next.setUTCDate(next.getUTCDate() + 1)
    const url = `${siteUrl}?id=${i.id}`
    lines.push(
      "BEGIN:VEVENT", `UID:${i.id}@hack-calendar`, `DTSTAMP:${day}T000000Z`,
      `DTSTART;VALUE=DATE:${day}`, `DTEND;VALUE=DATE:${next.toISOString().slice(0, 10).replaceAll("-", "")}`,
      `SUMMARY:${esc(`${i.org} ${i.title}`)}`, `DESCRIPTION:${esc(`${i.summary}\n${url}`)}`, `URL:${url}`,
      "TRANSP:TRANSPARENT", "END:VEVENT",
    )
  }
  lines.push("END:VCALENDAR")
  return lines.map(fold).join("\r\n") + "\r\n"
}
