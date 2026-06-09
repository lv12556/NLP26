import { useRef, useEffect } from 'react'

interface Props {
  values: number[]           // 0-100 for each axis
  labels: string[]
  size?: number
  progress: number           // 0-1, animates from 0
}

export default function RadarChart({ values, labels, size = 240, progress }: Props) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const c = ref.current; if (!c) return
    const ctx = c.getContext('2d'); if (!ctx) return
    c.width = size; c.height = size

    const cx = size / 2; const cy = size / 2
    const r = size * 0.35
    const count = labels.length
    const t = Math.min(1, progress) // animated progress 0→1

    ctx.clearRect(0, 0, size, size)

    // Grid rings
    for (let ring = 1; ring <= 3; ring++) {
      ctx.beginPath()
      for (let i = 0; i <= count; i++) {
        const a = (Math.PI * 2 * i) / count - Math.PI / 2
        const x = cx + Math.cos(a) * r * (ring / 3)
        const y = cy + Math.sin(a) * r * (ring / 3)
        i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)
      }
      ctx.closePath()
      ctx.strokeStyle = `rgba(74,143,168,${0.05 + ring * 0.04})`
      ctx.lineWidth = 1
      ctx.stroke()
    }

    // Axis lines
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count - Math.PI / 2
      ctx.beginPath()
      ctx.moveTo(cx, cy)
      ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r)
      ctx.strokeStyle = 'rgba(74,143,168,0.1)'
      ctx.stroke()
    }

    // Data polygon (animated by progress)
    ctx.beginPath()
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count - Math.PI / 2
      const v = (values[i] / 100) * t
      const x = cx + Math.cos(a) * r * v
      const y = cy + Math.sin(a) * r * v
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)
    }
    ctx.closePath()
    ctx.fillStyle = 'rgba(74,143,168,0.12)'
    ctx.fill()
    ctx.strokeStyle = 'rgba(74,143,168,0.5)'
    ctx.lineWidth = 1.5
    ctx.stroke()

    // Vertices + labels
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count - Math.PI / 2
      const v = (values[i] / 100) * t
      const x = cx + Math.cos(a) * r * v
      const y = cy + Math.sin(a) * r * v

      ctx.beginPath(); ctx.arc(x, y, 3, 0, Math.PI * 2)
      ctx.fillStyle = '#4a8fa8'; ctx.fill()

      const lx = cx + Math.cos(a) * (r + 26)
      const ly = cy + Math.sin(a) * (r + 26)
      ctx.fillStyle = 'rgba(200,214,229,0.4)'
      ctx.font = '8px Inter, sans-serif'
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
      ctx.fillText(labels[i], lx, ly)

      const vx = cx + Math.cos(a) * (r * v + 14)
      const vy = cy + Math.sin(a) * (r * v + 14)
      ctx.fillStyle = 'rgba(74,143,168,0.6)'
      ctx.font = '7px monospace'
      ctx.fillText(`${Math.round(values[i] * t)}`, vx, vy)
    }
  }, [values, labels, size, progress])

  return (
    <canvas ref={ref} style={{
      width: size, height: size,
      filter: 'drop-shadow(0 0 16px rgba(74,143,168,0.15))',
    }} />
  )
}
