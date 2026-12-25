import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig, type Plugin } from "vite"
import { toICS } from "./src/lib/ics.ts"

const SITE = "https://gomgi851.github.io/hack-calendar/"

/** 캘린더 앱이 구독할 calendar.ics 를 빌드할 때 만든다 */
const calendarFile = (): Plugin => ({
  name: "calendar-ics",
  apply: "build",
  generateBundle() {
    const incidents = JSON.parse(readFileSync("public/data/incidents.json", "utf8"))
    this.emitFile({ type: "asset", fileName: "calendar.ics", source: toICS(incidents, SITE) })
  },
})

/** 개발 중 데이터 파일이 바뀌면 화면을 새로고침한다 */
const reloadOnData = (): Plugin => ({
  name: "reload-on-data",
  configureServer(server) {
    server.watcher.add("public/data")
    // 서버가 뜬 뒤 생긴 파일은 다시 시작해야 찾을 수 있다
    server.watcher.on("add", (file) => /public[\\/]data[\\/].+\.json$/.test(file) && server.restart())
    server.watcher.on("change", (file) => {
      if (/public[\\/]data[\\/].+\.json$/.test(file)) server.ws.send({ type: "full-reload" })
    })
  },
})

export default defineConfig({
  base: "/hack-calendar/",
  plugins: [react(), tailwindcss(), calendarFile(), reloadOnData()],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
})
