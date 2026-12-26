import type { TouchEvent } from "react"

let from: { x: number; y: number } | null = null

/** 손가락으로 옆으로 밀면 앞뒤로 간다. 화면 끝에서 시작한 밀기는 브라우저의 뒤로 가기에 맡긴다 */
export const swipe = (onPrev?: () => void, onNext?: () => void) => ({
  onTouchStart: (e: TouchEvent) => {
    const { clientX: x, clientY: y } = e.touches[0]
    from = e.touches.length === 1 && x > 24 && x < innerWidth - 24 ? { x, y } : null
  },
  onTouchEnd: (e: TouchEvent) => {
    if (!from) return
    const dx = e.changedTouches[0].clientX - from.x
    const dy = e.changedTouches[0].clientY - from.y
    from = null
    if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 2) return
    if (dx > 0) onPrev?.()
    else onNext?.()
  },
})
