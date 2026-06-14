import { useState, useRef, useMemo, useCallback, useEffect, Suspense } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { OrbitControls, Sparkles } from '@react-three/drei'
import * as THREE from 'three'
import behaviorDB from '../data/behaviorDB.json'

/* ─────────────────────────────────────────────
   Types
   ───────────────────────────────────────────── */
interface EmojiEntry {
  emoji: string; hexcode: string; meaning: string[]
  emotion: string[]; behavior: string[]
  urban_layer: string; day_phase: string
}
interface DNAPair { top: EmojiEntry; bottom: EmojiEntry; pairIndex: number }
interface NodeData { pos: THREE.Vector3; entry: EmojiEntry; strand: 'top' | 'bottom'; pairIndex: number }

/* ─────────────────────────────────────────────
   Helix geometry constants
   ───────────────────────────────────────────── */
const TURNS = 10
const HEIGHT_PER_TURN = 3.6
const TOTAL_HEIGHT = TURNS * HEIGHT_PER_TURN
const RADIUS = 2.5
const STRAND_COLOR = '#4a8fa8'
const EMOJI_OFFSET = 0.55 // how far emoji floats outward from strand

const layerColors: Record<string, string> = {
  transport: '#5a9fb8', labor: '#b8865a', consumption: '#8ab85a',
  social: '#b85a9f', loneliness: '#5a6fb8', emotion: '#b85a5a',
}
const layerLabels: Record<string, string> = {
  transport: 'TRANSPORT', labor: 'LABOR', consumption: 'CONSUMPTION',
  social: 'SOCIAL', loneliness: 'LONELINESS', emotion: 'EMOTION',
}
const phaseLabels: Record<string, string> = {
  morning: 'MORNING', morning_peak: 'MORNING PEAK', midday: 'MIDDAY',
  evening: 'EVENING', late_night: 'LATE NIGHT', all_day: 'ALL DAY',
}

/* ─────────────────────────────────────────────
   Helix math
   ───────────────────────────────────────────── */
function helixAngle(pairIndex: number, totalPairs: number): number {
  return (pairIndex / totalPairs) * TURNS * Math.PI * 2
}
function helixY(pairIndex: number, totalPairs: number): number {
  return (pairIndex / totalPairs) * TOTAL_HEIGHT - TOTAL_HEIGHT / 2
}
function helixPos(pairIndex: number, totalPairs: number, strand: 'top' | 'bottom'): THREE.Vector3 {
  const a = helixAngle(pairIndex, totalPairs) + (strand === 'bottom' ? Math.PI : 0)
  return new THREE.Vector3(RADIUS * Math.cos(a), helixY(pairIndex, totalPairs), RADIUS * Math.sin(a))
}
/** outward radial direction from helix axis at given pair */
function radialDir(pairIndex: number, totalPairs: number, strand: 'top' | 'bottom'): THREE.Vector3 {
  const a = helixAngle(pairIndex, totalPairs) + (strand === 'bottom' ? Math.PI : 0)
  return new THREE.Vector3(Math.cos(a), 0, Math.sin(a)).normalize()
}

/* ─────────────────────────────────────────────
   Pairing — cross-layer interleave
   ───────────────────────────────────────────── */
function createDNAPairs(entries: EmojiEntry[]): DNAPair[] {
  const order = ['transport', 'labor', 'consumption', 'social', 'loneliness', 'emotion']
  const by: Record<string, EmojiEntry[]> = {}; order.forEach(l => by[l] = [])
  entries.forEach(e => { const l = e.urban_layer || 'emotion'; if (!by[l]) by[l] = []; by[l].push(e) })
  const inter: EmojiEntry[] = []; let i = 0, more = true
  while (more) {
    more = false
    order.forEach(l => { if (i < (by[l]?.length || 0)) { inter.push(by[l][i]); more = true } })
    i++
  }
  const half = Math.floor(inter.length / 2)
  const pairs: DNAPair[] = []
  for (let j = 0; j < half; j++) {
    pairs.push({ top: inter[j], bottom: inter[inter.length - 1 - j], pairIndex: j })
  }
  return pairs
}

/* ─────────────────────────────────────────────
   Emoji texture cache
   ───────────────────────────────────────────── */
const texCache = new Map<string, THREE.CanvasTexture>()

function makeEmojiTex(entry: EmojiEntry, active: boolean, hover: boolean): THREE.CanvasTexture {
  const c = layerColors[entry.urban_layer] || STRAND_COLOR
  const bright = active ? '#ffffff' : hover ? '#d8f0ff' : c
  const k = `${entry.emoji}-${active}-${hover}`
  if (texCache.has(k)) return texCache.get(k)!

  const S = 128; const cv = document.createElement('canvas')
  cv.width = S; cv.height = S
  const ctx = cv.getContext('2d')!; const cx = S / 2; const cy = S / 2
  const R = active ? 50 : hover ? 44 : 38

  // glow
  const g = ctx.createRadialGradient(cx, cy, R * 0.4, cx, cy, R * 1.6)
  g.addColorStop(0, bright + '44'); g.addColorStop(1, 'transparent')
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, R * 1.6, 0, Math.PI * 2); ctx.fill()

  // bg disc
  ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2)
  ctx.fillStyle = `rgba(8,14,22,${active ? 0.95 : hover ? 0.88 : 0.75})`; ctx.fill()
  ctx.strokeStyle = bright + (active ? 'cc' : '77'); ctx.lineWidth = active ? 2.5 : 1.5; ctx.stroke()

  // emoji
  const fs = active ? 46 : hover ? 40 : 34
  ctx.font = `${fs}px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", serif`
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
  ctx.fillText(entry.emoji, cx, cy + 1)

  const t = new THREE.CanvasTexture(cv); t.minFilter = THREE.LinearFilter
  texCache.set(k, t); return t
}

/* ─────────────────────────────────────────────
   3D DNA Helix
   ───────────────────────────────────────────── */
function DNAHelix({
  onSelect, selectedPair, hoveredPair, setHoveredPair,
  nodeRefs,
}: {
  onSelect: (n: NodeData) => void
  selectedPair: number | null
  hoveredPair: number | null
  setHoveredPair: (i: number | null) => void
  nodeRefs: React.MutableRefObject<Map<string, any>>
}) {
  const pairs = useMemo(() => createDNAPairs(behaviorDB as EmojiEntry[]), [])
  const totalPairs = pairs.length
  const groupRef = useRef<THREE.Group>(null!)

  // ── curves ──
  const curves = useMemo(() => {
    const N = TURNS * 80
    const p1: THREE.Vector3[] = []; const p2: THREE.Vector3[] = []
    for (let i = 0; i <= N; i++) {
      const a = (i / N) * TURNS * Math.PI * 2
      const y = (i / N) * TOTAL_HEIGHT - TOTAL_HEIGHT / 2
      p1.push(new THREE.Vector3(RADIUS * Math.cos(a), y, RADIUS * Math.sin(a)))
      p2.push(new THREE.Vector3(RADIUS * Math.cos(a + Math.PI), y, RADIUS * Math.sin(a + Math.PI)))
    }
    return { c1: new THREE.CatmullRomCurve3(p1), c2: new THREE.CatmullRomCurve3(p2) }
  }, [])

  // ── tube geometries ──
  const tubes = useMemo(() => ({
    // main thin strand
    s1: new THREE.TubeGeometry(curves.c1, 500, 0.05, 8, false),
    s2: new THREE.TubeGeometry(curves.c2, 500, 0.05, 8, false),
    // glow halo (larger, transparent)
    g1: new THREE.TubeGeometry(curves.c1, 300, 0.16, 8, false),
    g2: new THREE.TubeGeometry(curves.c2, 300, 0.16, 8, false),
  }), [curves])

  // ── materials ──
  const strandMat = useMemo(() => new THREE.MeshStandardMaterial({
    color: '#7cc8e0', emissive: '#4a8fa8', emissiveIntensity: 0.7,
    metalness: 0.3, roughness: 0.25,
  }), [])
  const glowMat = useMemo(() => new THREE.MeshBasicMaterial({
    color: '#4a8fa8', transparent: true, opacity: 0.13, depthWrite: false,
  }), [])

  // ── rungs: InstancedMesh cylinders ──
  const rungRef = useRef<THREE.InstancedMesh>(null!)
  const rungGeom = useMemo(() => new THREE.CylinderGeometry(0.04, 0.04, 0.6, 6, 1), [])
  const rungMat = useMemo(() => new THREE.MeshStandardMaterial({
    color: '#4a8fa8', emissive: '#4a8fa8', emissiveIntensity: 0.5,
    metalness: 0.3, roughness: 0.4, transparent: true, opacity: 0.55,
  }), [])

  // ── connection spheres: InstancedMesh ──
  const sphereRef = useRef<THREE.InstancedMesh>(null!)
  const sphereGeom = useMemo(() => new THREE.SphereGeometry(0.08, 8, 6), [])
  const sphereMat = useMemo(() => new THREE.MeshStandardMaterial({
    color: '#a0d8f0', emissive: '#4a8fa8', emissiveIntensity: 0.9,
    metalness: 0.2, roughness: 0.2,
  }), [])

  // ── set rung & sphere transforms ──
  const dummy = useMemo(() => new THREE.Object3D(), [])

  useMemo(() => {
    if (!rungRef.current || !sphereRef.current) return
    pairs.forEach((_pair, i) => {
      const p1 = helixPos(i, totalPairs, 'top')
      const p2 = helixPos(i, totalPairs, 'bottom')
      const mid = p1.clone().add(p2).multiplyScalar(0.5)
      const dir = p2.clone().sub(p1)
      const len = dir.length()

      // rung cylinder
      dummy.position.copy(mid)
      dummy.scale.set(1, len / 0.6, 1) // scale Y to match distance
      // align Y-axis of cylinder to dir
      const yAxis = new THREE.Vector3(0, 1, 0)
      const q = new THREE.Quaternion().setFromUnitVectors(yAxis, dir.normalize())
      dummy.rotation.setFromQuaternion(q)
      dummy.updateMatrix()
      rungRef.current.setMatrixAt(i, dummy.matrix)

      // spheres at each end
      dummy.position.copy(p1)
      dummy.scale.set(1, 1, 1)
      dummy.updateMatrix()
      sphereRef.current.setMatrixAt(i * 2, dummy.matrix)

      dummy.position.copy(p2)
      dummy.updateMatrix()
      sphereRef.current.setMatrixAt(i * 2 + 1, dummy.matrix)
    })
    rungRef.current.instanceMatrix.needsUpdate = true
    sphereRef.current.instanceMatrix.needsUpdate = true

    // color active rung
    if (selectedPair !== null || hoveredPair !== null) {
      const active = selectedPair ?? hoveredPair
      pairs.forEach((_, i) => {
        const isActive = i === active
        rungRef.current.setColorAt(i, new THREE.Color(isActive ? '#a0e0ff' : '#4a8fa8'))
        sphereRef.current.setColorAt(i * 2, new THREE.Color(isActive ? '#ffffff' : '#a0d8f0'))
        sphereRef.current.setColorAt(i * 2 + 1, new THREE.Color(isActive ? '#ffffff' : '#a0d8f0'))
      })
      if (rungRef.current.instanceColor) rungRef.current.instanceColor.needsUpdate = true
      if (sphereRef.current.instanceColor) sphereRef.current.instanceColor.needsUpdate = true
    }
  }, [pairs, totalPairs, selectedPair, hoveredPair, dummy])

  // ── node list ──
  const nodes: NodeData[] = useMemo(() => {
    const arr: NodeData[] = []
    pairs.forEach(pair => {
      const pt = helixPos(pair.pairIndex, totalPairs, 'top')
      const pb = helixPos(pair.pairIndex, totalPairs, 'bottom')
      // offset emoji outward
      const dt = radialDir(pair.pairIndex, totalPairs, 'top')
      const db = radialDir(pair.pairIndex, totalPairs, 'bottom')
      arr.push({ pos: pt.clone().add(dt.multiplyScalar(EMOJI_OFFSET)), entry: pair.top, strand: 'top', pairIndex: pair.pairIndex })
      arr.push({ pos: pb.clone().add(db.multiplyScalar(EMOJI_OFFSET)), entry: pair.bottom, strand: 'bottom', pairIndex: pair.pairIndex })
    })
    return arr
  }, [pairs, totalPairs])

  // ── update ref map ──
  useEffect(() => {
    const m = new Map<string, any>()
    nodes.forEach(n => m.set(`${n.pairIndex}-${n.strand}`, { pos: n.pos.clone(), entry: n.entry, strand: n.strand, pairIndex: n.pairIndex }))
    nodeRefs.current = m
  }, [nodes, nodeRefs])

  return (
    <group ref={groupRef}>
      {/* Glow halo tubes */}
      <mesh geometry={tubes.g1} material={glowMat} renderOrder={0} />
      <mesh geometry={tubes.g2} material={glowMat} renderOrder={0} />

      {/* Main thin strand tubes */}
      <mesh geometry={tubes.s1} material={strandMat} renderOrder={1} />
      <mesh geometry={tubes.s2} material={strandMat} renderOrder={1} />

      {/* Rungs + spheres */}
      <instancedMesh ref={rungRef} args={[rungGeom, rungMat, pairs.length]} />
      <instancedMesh ref={sphereRef} args={[sphereGeom, sphereMat, pairs.length * 2]} />

      {/* Emoji sprites — render last, never hidden */}
      {nodes.map(n => {
        const active = n.pairIndex === selectedPair
        const hov = n.pairIndex === hoveredPair
        const tex = makeEmojiTex(n.entry, active, hov)
        const s = active ? 1.65 : hov ? 1.35 : 1.0

        return (
          <sprite
            key={`${n.pairIndex}-${n.strand}`}
            position={n.pos}
            scale={[s * 1.1, s * 1.1, 1]}
            renderOrder={999}
            onPointerOver={e => { e.stopPropagation(); setHoveredPair(n.pairIndex); document.body.style.cursor = 'pointer' }}
            onPointerOut={() => { setHoveredPair(null); document.body.style.cursor = 'auto' }}
            onClick={e => { e.stopPropagation(); onSelect(n) }}
          >
            <spriteMaterial map={tex} transparent depthWrite={false} depthTest={true} />
          </sprite>
        )
      })}
    </group>
  )
}

/* ─────────────────────────────────────────────
   Particle field + auto-scroll
   ───────────────────────────────────────────── */
function ParticleField() {
  const geo = useMemo(() => {
    const c = 500; const p = new Float32Array(c * 3)
    for (let i = 0; i < c * 3; i++) p[i] = (Math.random() - 0.5) * 45
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3))
    return g
  }, [])
  const mat = useMemo(() => new THREE.PointsMaterial({
    color: '#4a8fa8', size: 0.05, transparent: true, opacity: 0.45,
    depthWrite: false, blending: THREE.AdditiveBlending,
  }), [])
  const ref = useRef<THREE.Points>(null!)
  useFrame((_, dt) => { ref.current.rotation.y += dt * 0.025; ref.current.rotation.x += dt * 0.012 })
  return <points ref={ref} geometry={geo} material={mat} />
}

function AutoScroll({ spd }: { spd: number }) {
  const { camera } = useThree()
  useFrame((_, dt) => { camera.position.applyAxisAngle(new THREE.Vector3(0, 1, 0), dt * spd * 0.3); camera.lookAt(0, 0, 0) })
  return null
}

/* ─────────────────────────────────────────────
   Screen position tracker
   ───────────────────────────────────────────── */
function ScreenTracker({ worldPos, setter }: { worldPos: THREE.Vector3 | null; setter: (p: { x: number; y: number } | null) => void }) {
  const { camera, size } = useThree()
  useFrame(() => {
    if (!worldPos) { setter(null); return }
    const v = worldPos.clone().project(camera)
    setter({ x: (v.x * 0.5 + 0.5) * size.width, y: (-v.y * 0.5 + 0.5) * size.height })
  })
  return null
}

/* ─────────────────────────────────────────────
   HTML Info Panel
   ───────────────────────────────────────────── */
function InfoPanel({ node, screenPos, onClose }: {
  node: NodeData | null; screenPos: { x: number; y: number } | null; onClose: () => void
}) {
  if (!node || !screenPos) return null
  const { entry } = node; const lc = layerColors[entry.urban_layer] || STRAND_COLOR
  const left = Math.min(screenPos.x + 40, window.innerWidth - 390)
  const top = Math.max(20, Math.min(screenPos.y - 200, window.innerHeight - 540))

  return (
    <div style={{
      position: 'fixed', left, top, width: 370, zIndex: 50,
      background: 'rgba(6,10,16,0.94)', border: `1px solid ${lc}33`,
      backdropFilter: 'blur(20px)', borderRadius: 3,
      fontFamily: 'var(--font-mono)', pointerEvents: 'auto',
      animation: 'pnl 0.3s cubic-bezier(0.22,1,0.36,1)',
      boxShadow: `0 0 50px rgba(0,0,0,0.7), 0 0 100px ${lc}08`,
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 16px', borderBottom: `1px solid ${lc}18`, background: 'rgba(0,0,0,0.3)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <div style={{ width: 7, height: 7, borderRadius: '50%', background: lc, boxShadow: `0 0 6px ${lc}` }} />
          <span style={{ fontSize: 9, letterSpacing: 3, color: lc, opacity: 0.8 }}>🧬 GENE #{String(node.pairIndex + 1).padStart(3, '0')}</span>
        </div>
        <button onClick={onClose} style={{ background: 'none', border: 'none', color: '#4a8fa8', cursor: 'pointer', fontSize: 16, lineHeight: 1, opacity: 0.5 }}>×</button>
      </div>
      <div style={{ display: 'flex', justifyContent: 'center', padding: '14px 0 6px', background: `radial-gradient(ellipse at center, ${lc}0d 0%, transparent 70%)`, perspective: '400px' }}>
        <span style={{
          fontSize: 50,
          filter: `drop-shadow(0 0 14px ${lc}66)`,
          animation: 'dnaEmojiSpin 12s linear infinite',
          transformStyle: 'preserve-3d',
          display: 'inline-block',
        }}>{entry.emoji}</span>
      </div>
      <div style={{ padding: '2px 16px 14px' }}>
        <Rw label="DESIGNATION" val={entry.meaning.slice(0, 3).join('  ·  ')} c={lc} />
        <Rw label="UNICODE" val={`U+${entry.hexcode.split(' ')[0]}`} c={lc} />
        <Rw label="EMOTION" val={entry.emotion.join('  ·  ')} c={lc} />
        <Rw label="BEHAVIOR" val={entry.behavior.slice(0, 4).map(b => b.toUpperCase()).join('  ·  ')} c={lc} />
        <Rw label="URBAN LAYER" val={layerLabels[entry.urban_layer] || entry.urban_layer.toUpperCase()} c={lc} />
        <Rw label="DAY PHASE" val={phaseLabels[entry.day_phase] || entry.day_phase.toUpperCase()} c={lc} />
        <div style={{ marginTop: 12, padding: '10px 12px', borderLeft: `1px solid ${lc}44`, background: 'rgba(0,0,0,0.25)' }}>
          <div style={{ fontSize: 7, letterSpacing: 2, color: lc, opacity: 0.4, marginBottom: 5 }}>▸ CIVILIZATION CONTEXT</div>
          <div style={{ fontSize: 9, lineHeight: 1.7, color: '#c8d6e5', opacity: 0.5, letterSpacing: 0.3, fontStyle: 'italic' }}>{genCtx(entry)}</div>
        </div>
      </div>
      <style>{`
        @keyframes pnl{from{opacity:0;transform:translateX(-10px) scale(.96)}to{opacity:1;transform:translateX(0) scale(1)}}
        @keyframes dnaEmojiSpin{from{transform:perspective(400px) rotateY(0deg)}to{transform:perspective(400px) rotateY(360deg)}}
      `}</style>
    </div>
  )
}
function Rw({ label, val, c }: { label: string; val: string; c: string }) {
  return <div style={{ marginBottom: 8 }}><div style={{ fontSize: 6.5, letterSpacing: 2.5, color: c, opacity: 0.38, marginBottom: 2 }}>{label}</div><div style={{ fontSize: 9, letterSpacing: 0.4, color: '#c8d6e5', opacity: 0.6 }}>{val}</div></div>
}
function genCtx(e: EmojiEntry): string {
  const t: Record<string, string[]> = {
    transport: [`This organism spent 8–15% of conscious existence in transit between shelter and labor site. The ${e.emoji} marker encodes territorial displacement — a ritual accepted as inevitable.`],
    labor: [`The ${e.emoji} symbol anchored "productivity": structured exchange of cognitive output for resource tokens. Subjects internalized labor demands as moral imperatives.`],
    consumption: [`Satisfaction from ${e.emoji} events decayed within 48 hours, yet the cycle persisted for millennia. This organism regulated emotion through acquisition.`],
    social: [`The ${e.emoji} glyph functioned as a digital grooming gesture — micro-validations exchanged to maintain alliance bonds in the "attention economy."`],
    loneliness: [`A species evolved for tribal living chose increasing self-isolation. They built cities of millions, then retreated to tiny dwellings. ${e.emoji} was the nervous system's silent protest.`],
    emotion: [`After 200,000 years of nuanced emotional language, this species compressed their affective range into ~200 pictograms. ${e.emoji} encoded complex internal states into a single glyph.`],
  }
  const pool = t[e.urban_layer] || t.emotion
  const seed = parseInt(e.hexcode.replace(/\s/g, '').slice(0, 4), 16) || 0
  return pool[seed % pool.length]
}

/* ─────────────────────────────────────────────
   MAIN PAGE
   ───────────────────────────────────────────── */
export default function Page_DNA() {
  const [selPair, setSelPair] = useState<number | null>(null)
  const [hovPair, setHovPair] = useState<number | null>(null)
  const [selNode, setSelNode] = useState<NodeData | null>(null)
  const [scrPos, setScrPos] = useState<{ x: number; y: number } | null>(null)
  const nodeRefs = useRef<Map<string, any>>(new Map())
  const worldRef = useRef<THREE.Vector3 | null>(null)

  const onSelect = useCallback((n: NodeData) => {
    setSelNode(n); setSelPair(n.pairIndex); worldRef.current = n.pos.clone()
  }, [])
  const onClose = useCallback(() => {
    setSelNode(null); setSelPair(null); worldRef.current = null; setScrPos(null)
  }, [])

  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k)
  }, [onClose])

  return (
    <div style={{ position: 'fixed', inset: 0, background: '#060a10', fontFamily: 'var(--font-mono)', overflow: 'hidden' }}>
      <Canvas
        camera={{ position: [7, 3, 10], fov: 50, near: 0.3, far: 80 }}
        gl={{ antialias: true, alpha: false }}
        style={{ position: 'absolute', inset: 0 }}
        onPointerMissed={() => { setHovPair(null); document.body.style.cursor = 'auto' }}
      >
        <Suspense fallback={null}>
          <color attach="background" args={['#060a10']} />
          <fog attach="fog" args={['#060a10', 18, 55]} />
          <ambientLight intensity={0.35} />
          <pointLight position={[8, 10, 8]} intensity={1.5} color="#4a8fa8" />
          <pointLight position={[-8, -5, -5]} intensity={0.7} color="#2a5f78" />
          <pointLight position={[0, 0, 10]} intensity={0.5} color="#6ab8d8" />

          <DNAHelix onSelect={onSelect} selectedPair={selPair} hoveredPair={hovPair} setHoveredPair={setHovPair} nodeRefs={nodeRefs} />
          <ParticleField />
          <Sparkles count={150} scale={[20, TOTAL_HEIGHT, 20]} size={3} speed={0.2} color="#4a8fa8" opacity={0.25} />
          <AutoScroll spd={0.4} />
          <OrbitControls
            enablePan enableZoom
            autoRotate autoRotateSpeed={0.35}
            minPolarAngle={Math.PI * 0.2} maxPolarAngle={Math.PI * 0.8}
            minDistance={4} maxDistance={20}
            target={[0, 0, 0]}
          />
          <ScreenTracker worldPos={worldRef.current} setter={setScrPos} />
        </Suspense>
      </Canvas>

      <InfoPanel node={selNode} screenPos={scrPos} onClose={onClose} />

      {/* Top bar */}
      <div style={{
        position: 'absolute', top: 0, left: 0, right: 0, zIndex: 10, height: 44,
        display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 32px',
        borderBottom: '1px solid rgba(74,143,168,0.1)',
        background: 'linear-gradient(to bottom, rgba(6,10,16,0.92) 0%, rgba(6,10,16,0.4) 75%, transparent 100%)',
        backdropFilter: 'blur(6px)', pointerEvents: 'auto',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ fontSize: 16 }}>🧬</span>
          <span style={{ fontSize: 11, letterSpacing: 5, color: '#4a8fa8', fontWeight: 300 }}>EMOJI DNA · 3D DOUBLE HELIX</span>
        </div>
        <div style={{ fontSize: 8, letterSpacing: 2, color: 'rgba(74,143,168,0.4)' }}>
          🖱 DRAG ORBIT · SCROLL ZOOM · CLICK EMOJI &nbsp;|&nbsp; ESC CLOSE
        </div>
      </div>

      {/* Bottom legend */}
      <div style={{ position: 'absolute', bottom: 24, left: '50%', transform: 'translateX(-50%)', zIndex: 10, display: 'flex', gap: 16, pointerEvents: 'auto' }}>
        {Object.entries(layerLabels).map(([k, l]) => (
          <div key={k} style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
            <div style={{ width: 7, height: 7, borderRadius: '50%', background: layerColors[k], boxShadow: `0 0 5px ${layerColors[k]}88` }} />
            <span style={{ fontSize: 6.5, letterSpacing: 1.5, color: 'rgba(200,214,229,0.3)' }}>{l}</span>
          </div>
        ))}
      </div>

      {/* Scanlines + vignette */}
      <div style={{ position: 'absolute', inset: 0, zIndex: 3, pointerEvents: 'none', background: 'repeating-linear-gradient(to bottom, transparent 0px, transparent 2px, rgba(255,255,255,0.005) 2px, rgba(255,255,255,0.005) 4px)' }} />
      <div style={{ position: 'absolute', inset: 0, zIndex: 3, pointerEvents: 'none', background: 'radial-gradient(ellipse at center, transparent 50%, rgba(6,10,16,0.5) 100%)' }} />
      <Corners />
    </div>
  )
}

function Corners() {
  const B = ({ rot, top, left, right, bottom }: { rot: number; top?: boolean; left?: boolean; right?: boolean; bottom?: boolean }) => (
    <div style={{ position: 'absolute', top: top ? 50 : undefined, left: left ? 28 : undefined, right: right ? 28 : undefined, bottom: bottom ? 28 : undefined, width: 22, height: 22, zIndex: 4, pointerEvents: 'none', borderStyle: 'solid', borderColor: 'rgba(74,143,168,0.15)', borderWidth: '1px 1px 0 0', transform: `rotate(${rot}deg)` }} />
  )
  return <><B rot={0} top left /><B rot={90} top right /><B rot={-90} left bottom /><B rot={180} right bottom /></>
}
