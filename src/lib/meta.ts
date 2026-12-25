import {
  Bug, Building2, FileLock2, GraduationCap, HeartPulse, Landmark, RadioTower,
  Shapes, ShoppingCart, UserRoundX, Waves, Coins, type LucideIcon,
} from "lucide-react"
import type { AttackType, CategoryId, Status } from "@/types"

export const CATEGORIES: { id: CategoryId; label: string; icon: LucideIcon }[] = [
  { id: "finance", label: "금융", icon: Landmark },
  { id: "government", label: "정부·공공", icon: Building2 },
  { id: "telecom", label: "통신", icon: RadioTower },
  { id: "medical", label: "의료", icon: HeartPulse },
  { id: "education", label: "교육", icon: GraduationCap },
  { id: "commerce", label: "쇼핑·플랫폼", icon: ShoppingCart },
  { id: "other", label: "기타", icon: Shapes },
]
export const ATTACKS: { id: AttackType; label: string; icon: LucideIcon }[] = [
  { id: "leak", label: "정보 유출", icon: UserRoundX },
  { id: "ransomware", label: "랜섬웨어", icon: FileLock2 },
  { id: "ddos", label: "디도스", icon: Waves },
  { id: "theft", label: "자산 탈취", icon: Coins },
  { id: "intrusion", label: "침입", icon: Bug },
]
export const STATUS: Record<Status, string> = {
  confirmed: "확인됨",
  investigating: "조사 중",
  claimed: "해커 주장",
}
export const category = (id: CategoryId) => CATEGORIES.find((c) => c.id === id)!
export const attack = (id: AttackType) => ATTACKS.find((a) => a.id === id)!
export const fill = (id: CategoryId) => `var(--${id})`
export const iconColor = (id: CategoryId) => `var(--${id}-i)`
