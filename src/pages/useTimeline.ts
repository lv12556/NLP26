import { useState, useEffect, useRef } from 'react'

const STAGE_TIMES = [0, 2000, 6000, 10000, 13000, 18000, 21000] as const
const TOTAL = 26000

export function useTimeline() {
  const [stage, setStage] = useState(0)
  const [elapsed, setElapsed] = useState(0)
  const started = useRef(false)

  useEffect(() => {
    if (started.current) return
    started.current = true
    const startTime = performance.now()
    let raf = 0

    const tick = (now: number) => {
      const e = now - startTime
      setElapsed(e)
      let s = 0; for (let i = STAGE_TIMES.length - 1; i >= 0; i--) { if (e >= STAGE_TIMES[i]) { s = i; break } }
      setStage(Math.max(0, s))
      if (e < TOTAL) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [])

  // progress within current stage (0-1)
  const progress = (() => {
    const start = STAGE_TIMES[stage]
    const end = STAGE_TIMES[stage + 1] ?? TOTAL
    return Math.min(1, Math.max(0, (elapsed - start) / (end - start)))
  })()

  return { stage, elapsed, progress }
}
