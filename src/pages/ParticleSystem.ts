/* ─────────────────────────────────────────────
   Human silhouette outline points (normalized 0-1)
   ───────────────────────────────────────────── */
function generateSilhouettePoints(count: number): { x: number; y: number }[] {
  const pts: { x: number; y: number }[] = []

  // Head (oval) - ~25%
  const headCX = 0.5; const headCY = 0.16; const headRX = 0.07; const headRY = 0.10
  for (let i = 0; i < count * 0.25; i++) {
    const a = (i / (count * 0.25)) * Math.PI * 2
    pts.push({ x: headCX + Math.cos(a) * headRX, y: headCY + Math.sin(a) * headRY })
  }

  // Neck - ~5%
  for (let i = 0; i < count * 0.05; i++) {
    pts.push({ x: 0.48 + Math.random() * 0.04, y: 0.24 + Math.random() * 0.03 })
  }

  // Shoulders + Torso outline - ~35%
  for (let i = 0; i < count * 0.35; i++) {
    const t = i / (count * 0.35)
    const y = 0.27 + t * 0.35
    // Width: wide at shoulders (0.20 each side), narrow at waist (0.10)
    const halfW = 0.20 - t * 0.10
    const side = i % 2 === 0 ? -1 : 1
    pts.push({ x: 0.5 + side * halfW * (0.8 + Math.random() * 0.2), y: y + (Math.random() - 0.5) * 0.02 })
  }

  // Arms (hanging from shoulders) - ~15%
  for (let i = 0; i < count * 0.15; i++) {
    const t = i / (count * 0.15)
    const side = i % 2 === 0 ? -1 : 1
    const armX = 0.5 + side * (0.22 + t * 0.04)
    const armY = 0.28 + t * 0.28
    pts.push({ x: armX + (Math.random() - 0.5) * 0.03, y: armY + (Math.random() - 0.5) * 0.02 })
  }

  // Legs - ~20%
  for (let i = 0; i < count * 0.20; i++) {
    const t = i / (count * 0.20)
    const side = i % 2 === 0 ? -1 : 1
    const legX = 0.5 + side * (0.06 + Math.random() * 0.04)
    const legY = 0.60 + t * 0.30
    pts.push({ x: legX, y: legY })
  }

  return pts
}

/* ─────────────────────────────────────────────
   Particle type
   ───────────────────────────────────────────── */
export interface Particle {
  x: number; y: number        // current position (pixels)
  tx: number; ty: number      // target position
  vx: number; vy: number      // velocity
  size: number
  alpha: number
  baseAlpha: number
  color: string
  scatterX: number; scatterY: number // scattered resting position
  silhouetteX: number; silhouetteY: number // silhouette target
}

/* ─────────────────────────────────────────────
   Create particles
   ───────────────────────────────────────────── */
export function createParticles(canvasW: number, canvasH: number): Particle[] {
  const count = 220
  const silhouette = generateSilhouettePoints(count)
  const particles: Particle[] = []

  for (let i = 0; i < count; i++) {
    const sx = Math.random() * canvasW
    const sy = Math.random() * canvasH
    const sp = silhouette[i] || silhouette[0]
    particles.push({
      x: sx, y: sy,
      tx: sx, ty: sy,
      vx: (Math.random() - 0.5) * 0.4,
      vy: (Math.random() - 0.5) * 0.4,
      size: 1 + Math.random() * 2.5,
      alpha: 0.3 + Math.random() * 0.4,
      baseAlpha: 0.3 + Math.random() * 0.4,
      color: '#4a8fa8',
      scatterX: sx,
      scatterY: sy,
      silhouetteX: sp.x * canvasW,
      silhouetteY: sp.y * canvasH,
    })
  }
  return particles
}

/* ─────────────────────────────────────────────
   Easing helpers
   ───────────────────────────────────────────── */
function lerp(a: number, b: number, t: number) { return a + (b - a) * t }
function easeOut(t: number) { return 1 - Math.pow(1 - t, 3) }

/* ─────────────────────────────────────────────
   Render frame
   ───────────────────────────────────────────── */
export function renderParticles(
  ctx: CanvasRenderingContext2D,
  particles: Particle[],
  stage: number,
  stageProgress: number, // 0-1 within current stage
  canvasW: number,
  canvasH: number,
  scanY: number,
) {
  // ── Stage logic ──
  if (stage === 0) {
    // Random slow float
    particles.forEach(p => {
      p.tx = p.scatterX + Math.sin(Date.now() * 0.001 + p.x * 0.01) * 30
      p.ty = p.scatterY + Math.cos(Date.now() * 0.0015 + p.y * 0.01) * 30
      p.alpha = p.baseAlpha
      p.color = '#4a8fa8'
    })
  } else if (stage === 1) {
    // Converge to silhouette
    const t = easeOut(stageProgress)
    particles.forEach(p => {
      p.tx = lerp(p.scatterX, p.silhouetteX, t)
      p.ty = lerp(p.scatterY, p.silhouetteY, t)
      p.alpha = p.baseAlpha + t * 0.3
    })
  } else if (stage === 2) {
    // Hold silhouette + scanline highlight
    particles.forEach(p => {
      p.tx = p.silhouetteX + Math.sin(Date.now() * 0.002 + p.y * 0.02) * 4
      p.ty = p.silhouetteY + Math.cos(Date.now() * 0.002 + p.x * 0.02) * 4
      const dist = Math.abs(p.y - scanY)
      const highlight = dist < 40 ? 1 - dist / 40 : 0
      p.alpha = p.baseAlpha + highlight * 0.6
      p.color = highlight > 0.5 ? '#c8e8ff' : '#4a8fa8'
      p.size = lerp(1 + Math.random() * 2.5, 4, highlight)
    })
  } else if (stage === 3) {
    // Explosion
    const t = easeOut(stageProgress)
    const cx = canvasW / 2; const cy = canvasH * 0.45
    particles.forEach(p => {
      const dx = p.x - cx; const dy = p.y - cy
      const dist = Math.sqrt(dx * dx + dy * dy) || 1
      const speed = (3 + Math.random() * 6) * (1 - t * 0.6)
      p.tx = p.x + (dx / dist) * speed
      p.ty = p.y + (dy / dist) * speed
      p.alpha = 0.8 - t * 0.5
      p.color = t < 0.3 ? '#ffffff' : '#4a8fa8'
      p.size = lerp(3, 1.5, t)
    })
  } else {
    // Stages 4-6: fade out, slow drift
    particles.forEach(p => {
      p.vx *= 0.98; p.vy *= 0.98
      p.tx = p.x + p.vx
      p.ty = p.y + p.vy
      p.alpha = Math.max(0, p.alpha - 0.003)
      p.color = '#4a8fa8'
    })
  }

  // ── Move particles toward targets ──
  particles.forEach(p => {
    p.x = lerp(p.x, p.tx, stage === 3 ? 0.08 : 0.03)
    p.y = lerp(p.y, p.ty, stage === 3 ? 0.08 : 0.03)
  })

  // ── Draw ──
  ctx.clearRect(0, 0, canvasW, canvasH)

  // Connection lines (stages 1-2 only)
  if (stage === 1 || stage === 2) {
    for (let i = 0; i < particles.length; i += 3) {
      for (let j = i + 1; j < particles.length; j += 3) {
        const dx = particles[i].x - particles[j].x
        const dy = particles[i].y - particles[j].y
        const dist = Math.sqrt(dx * dx + dy * dy)
        if (dist < 55 && particles[i].alpha > 0.1 && particles[j].alpha > 0.1) {
          ctx.beginPath()
          ctx.moveTo(particles[i].x, particles[i].y)
          ctx.lineTo(particles[j].x, particles[j].y)
          ctx.strokeStyle = `rgba(74,143,168,${(1 - dist / 55) * 0.06})`
          ctx.lineWidth = 0.5
          ctx.stroke()
        }
      }
    }
  }

  // Draw particles
  particles.forEach(p => {
    if (p.alpha < 0.02) return
    // Glow
    ctx.beginPath()
    ctx.arc(p.x, p.y, p.size * 2.5, 0, Math.PI * 2)
    ctx.fillStyle = `rgba(74,143,168,${(p.alpha * 0.08).toFixed(2)})`
    ctx.fill()

    // Core
    ctx.beginPath()
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2)
    const isWhite = p.color === '#ffffff'
    if (isWhite) {
      ctx.fillStyle = `rgba(255,255,255,${p.alpha.toFixed(2)})`
    } else {
      ctx.fillStyle = `rgba(74,143,168,${p.alpha.toFixed(2)})`
    }
    ctx.fill()
  })
}