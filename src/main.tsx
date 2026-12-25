import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import "wanted-sans/fonts/webfonts/variable/split/WantedSansVariable.css"
import "./index.css"
import App from "./App"

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
