import { useRef, useEffect } from 'react'

interface Props { active: boolean; onDone: () => void; triggerKey: number }

const EMOJIS = ['🌊','🔥','🌱','⚡','🧠','💀','✨','🌙','☕','💻','📱','😫','🛏️','🏢','🍱','💬','❤️','🔔','😶','🫠','😊','😴','🚇','🏃','💰','💸','🛒','🚗','🎧','😢','😭','🤯','💊','🏠','🔋','📡','🛡️','⚙️','🔮','🌀']

interface Particle {
  emoji: string
  x: number; y: number
  sx: number; sy: number    // start
  mx: number; my: number    // control point
  ex: number; ey: number    // end
  life: number
  speed: number
  size: number
  opacity: number
}

export default function DataRiver({ active, onDone, triggerKey }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const animRef = useRef(0)
  const particlesRef = useRef<Particle[]>([])

  useEffect(() => {
    if (!active) return
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const W = window.innerWidth; const H = window.innerHeight
    canvas.width = W; canvas.height = H

    // ── Spawn particles ──
    const count = 50
    const pts: Particle[] = []
    for (let i = 0; i < count; i++) {
      const side = Math.random()
      const sx = side < 0.33 ? -20 : side < 0.66 ? W + 20 : Math.random() * W
      const sy = side < 0.33 ? Math.random() * H : side < 0.66 ? Math.random() * H : -20

      // Flow toward the center-bottom area
      const ex = W * 0.3 + Math.random() * W * 0.4
      const ey = H * 0.4 + Math.random() * H * 0.2

      // Control point arcs the path upward
      const mx = (sx + ex) / 2 + (Math.random() - 0.5) * W * 0.6
      const my = (sy + ey) / 2 - Math.random() * H * 0.5

      pts.push({
        emoji: EMOJIS[Math.floor(Math.random() * EMOJIS.length)],
        x: sx, y: sy, sx, sy, mx, my, ex, ey,
        life: 0,
        speed: 0.004 + Math.random() * 0.008,
        size: 16 + Math.random() * 28,
        opacity: 0.5 + Math.random() * 0.4,
      })
    }
    particlesRef.current = pts

    const startTime = performance.now()
    const duration = 1400

    const animate = (now: number) => {
      const elapsed = now - startTime
      const globalT = Math.min(1, elapsed / duration)

      ctx.clearRect(0, 0, W, H)

      // Subtle background fog
      const bgAlpha = globalT < 0.3 ? globalT / 0.3 * 0.12 : globalT > 0.7 ? (1 - globalT) / 0.3 * 0.12 : 0.12
      ctx.fillStyle = `rgba(10,14,20,${bgAlpha})`
      ctx.fillRect(0, 0, W, H)

      pts.forEach(p => {
        p.life = Math.min(1, p.life + p.speed)

        // Eased progress
        const t = p.life
        const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2

        // Quadratic bezier
        const u = 1 - eased
        p.x = u * u * p.sx + 2 * u * eased * p.mx + eased * eased * p.ex
        p.y = u * u * p.sy + 2 * u * eased * p.my + eased * eased * p.ey

        // Opacity: peak at mid, fade at start and end
        const phaseOpacity = eased < 0.1 ? eased / 0.1
          : eased > 0.8 ? (1 - eased) / 0.2
          : 1
        const alpha = phaseOpacity * p.opacity * (1 - globalT * 0.5)

        if (alpha < 0.02) return

        ctx.save()
        ctx.globalAlpha = alpha
        ctx.font = `${p.size}px "Segoe UI Emoji", "Apple Color Emoji", serif`
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(p.emoji, p.x, p.y)

        // Glow
        ctx.globalAlpha = alpha * 0.3
        ctx.font = `${p.size * 1.5}px "Segoe UI Emoji", "Apple Color Emoji", serif`
        ctx.fillText(p.emoji, p.x, p.y)

        ctx.restore()
      })

      if (globalT < 1) {
        animRef.current = requestAnimationFrame(animate)
      } else {
        ctx.clearRect(0, 0, W, H)
        onDone()
      }
    }

    animRef.current = requestAnimationFrame(animate)
    return () => cancelAnimationFrame(animRef.current)
  }, [active, triggerKey, onDone])

  if (!active) return null

  return (
    <canvas
      ref={canvasRef}
      style={{
        position: 'fixed', inset: 0, zIndex: 999,
        pointerEvents: 'none',
      }}
    />
  )
}
