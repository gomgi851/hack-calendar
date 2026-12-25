import { BrainCircuit, Bug, Cloud, FileLock2, Fingerprint, Globe, KeyRound, Network, Shapes, type LucideIcon } from "lucide-react"
import type { Topic } from "@/types"

export const TOPICS: { id: Topic; label: string; icon: LucideIcon }[] = [
  { id: "ai", label: "AI 보안", icon: BrainCircuit },
  { id: "vuln", label: "취약점", icon: Bug },
  { id: "malware", label: "악성코드", icon: FileLock2 },
  { id: "web", label: "웹·앱", icon: Globe },
  { id: "cloud", label: "클라우드", icon: Cloud },
  { id: "crypto", label: "암호", icon: KeyRound },
  { id: "network", label: "네트워크", icon: Network },
  { id: "privacy", label: "개인정보", icon: Fingerprint },
  { id: "other", label: "기타", icon: Shapes },
]
export const topic = (id: Topic) => TOPICS.find((t) => t.id === id)!
