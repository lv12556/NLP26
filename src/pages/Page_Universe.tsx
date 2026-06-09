import { useState, useMemo, Suspense } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { OrbitControls, Text } from '@react-three/drei'
import * as THREE from 'three'
import { DataProvider, useData, DataForm, EmojiGene } from '../context/DataContext'

/* ─────────────────────────────────────────────
   Constants
   ───────────────────────────────────────────── */
const layerColors: Record<string, string> = {
  transport: '#5a9fb8', labor: '#b8865a', consumption: '#8ab85a',
  social: '#b85a9f', loneliness: '#5a6fb8', emotion: '#b85a5a',
}
const formLabels: Record<DataForm, string> = { INPUT: 'EXPRESSION', PARTICLE: 'DECONSTRUCTION', NETWORK: 'DISTRIBUTION', ANALYSIS: 'UNDERSTANDING', DNA: 'ENCODING' }
const forms: DataForm[] = ['INPUT', 'PARTICLE', 'NETWORK', 'ANALYSIS', 'DNA']

function lerp(a: number, b: number, t: number) { return a + (b - a) * t }

/* ─────────────────────────────────────────────
   3D Scene — renders based on current form
   ───────────────────────────────────────────── */
function SceneContent() {
  const { form, selectedEmojis, progress } = useData()
  const data = selectedEmojis.length > 0 ? selectedEmojis : ([
    { emoji: '🌙', hexcode: '1', meaning: ['night'], emotion: ['tired'], behavior: ['rest'], urban_layer: 'loneliness', day_phase: 'night' },
    { emoji: '☕', hexcode: '2', meaning: ['coffee'], emotion: ['tired'], behavior: ['caffeine'], urban_layer: 'consumption', day_phase: 'morning' },
    { emoji: '💻', hexcode: '3', meaning: ['work'], emotion: ['focused'], behavior: ['labor'], urban_layer: 'labor', day_phase: 'midday' },
    { emoji: '📱', hexcode: '4', meaning: ['phone'], emotion: ['anxious'], behavior: ['social'], urban_layer: 'social', day_phase: 'all_day' },
    { emoji: '🛏️', hexcode: '5', meaning: ['bed'], emotion: ['tired'], behavior: ['rest'], urban_layer: 'loneliness', day_phase: 'late_night' },
    { emoji: '😫', hexcode: '6', meaning: ['exhausted'], emotion: ['burnout'], behavior: ['collapse'], urban_layer: 'emotion', day_phase: 'late_night' },
  ] as EmojiGene[])

  const count = data.length

  // ── Particle positions ──
  const particlePositions = useMemo(() => {
    return data.map((_, i) => {
      const phi = Math.acos(2 * i / count - 1)
      const theta = Math.PI * (1 + Math.sqrt(5)) * i * 3
      const r = 3 + Math.random() * 4
      return new THREE.Vector3(r * Math.sin(phi) * Math.cos(theta), r * Math.sin(phi) * Math.sin(theta), r * Math.cos(phi))
    })
  }, [count, data])

  // ── Network positions (sphere) ──
  const networkPositions = useMemo(() => {
    return data.map((_, i) => {
      const phi = Math.acos(2 * i / count - 1)
      const theta = Math.PI * (1 + Math.sqrt(5)) * i
      const r = 7
      return new THREE.Vector3(r * Math.sin(phi) * Math.cos(theta), r * Math.sin(phi) * Math.sin(theta), r * Math.cos(phi))
    })
  }, [count, data])

  // ── Analysis positions (flat ring) ──
  const analysisPositions = useMemo(() => {
    return data.map((_, i) => {
      const angle = (i / count) * Math.PI * 2
      const r = 4.5
      return new THREE.Vector3(r * Math.cos(angle), 0, r * Math.sin(angle))
    })
  }, [count, data])

  // ── DNA positions (helix) ──
  const dnaPositions = useMemo(() => {
    return data.map((_, i) => {
      const turns = 5; const h = 20; const r = 2.2
      const angle = (i / count) * turns * Math.PI * 2
      const y = (i / count) * h - h / 2
      return new THREE.Vector3(r * Math.cos(angle), y, r * Math.sin(angle))
    })
  }, [count, data])

  // ── Morphing nodes ──
  function MorphNodes() {
    const meshRefs = useRef<THREE.Mesh[]>([])

    useFrame(() => {
      // Determine source and target based on form + progress
      const currentIdx = forms.indexOf(form)
      const prevForm = forms[Math.max(0, currentIdx - 1)]
      const fromPos = prevForm === 'PARTICLE' ? particlePositions
        : prevForm === 'NETWORK' ? networkPositions
        : prevForm === 'ANALYSIS' ? analysisPositions
        : prevForm === 'DNA' ? dnaPositions
        : particlePositions
      const toPos = form === 'PARTICLE' ? particlePositions
        : form === 'NETWORK' ? networkPositions
        : form === 'ANALYSIS' ? analysisPositions
        : form === 'DNA' ? dnaPositions
        : particlePositions

      meshRefs.current.forEach((mesh, i) => {
        if (!mesh || i >= data.length) return
        const from = fromPos[i % fromPos.length] || fromPos[0]
        const to = toPos[i % toPos.length] || toPos[0]
        mesh.position.lerpVectors(from, to, progress)
        const s = 0.8 + progress * 0.4
        mesh.scale.setScalar(s)
      })
    })

    return (
      <group>
        {data.map((gene, i) => (
          <mesh
            key={i}
            ref={el => { if (el) meshRefs.current[i] = el }}
          >
            <sphereGeometry args={[0.25, 12, 12]} />
            <meshBasicMaterial color={layerColors[gene.urban_layer] || '#4a8fa8'} />
            <mesh>
              <sphereGeometry args={[0.45, 8, 8]} />
              <meshBasicMaterial color={layerColors[gene.urban_layer] || '#4a8fa8'} transparent opacity={0.25} />
            </mesh>
          </mesh>
        ))}
      </group>
    )
  }

  // ── Connection lines ──
  function ConnLines() {
    const positions = form === 'PARTICLE' ? particlePositions
      : form === 'NETWORK' ? networkPositions
      : form === 'ANALYSIS' ? analysisPositions
      : dnaPositions

    const lineGeo = useMemo(() => {
      const pts: number[] = []
      data.forEach((_, i) => {
        const next = (i + 1) % data.length
        const p = positions[i]; const q = positions[next]
        pts.push(p.x, p.y, p.z, q.x, q.y, q.z)
      })
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3))
      return g
    }, [positions])

    return (
      <lineSegments geometry={lineGeo}>
        <lineBasicMaterial color="#4a8fa8" transparent opacity={0.2} />
      </lineSegments>
    )
  }

  // ── Central indicator ──
  function CenterGlow() {
    const ringRef = useRef<THREE.Mesh>(null!)
    useFrame((_, dt) => { ringRef.current.rotation.x += dt * 0.3; ringRef.current.rotation.y += dt * 0.5 })
    return (
      <mesh ref={ringRef}>
        <torusGeometry args={[1, 0.03, 8, 48]} />
        <meshBasicMaterial color="#4a8fa8" transparent opacity={0.4} />
      </mesh>
    )
  }

  return (
    <>
      <MorphNodes />
      <ConnLines />
      <CenterGlow />
      <OrbitControls enablePan enableZoom autoRotate autoRotateSpeed={0.3} minDistance={3} maxDistance={20} />
    </>
  )
}

/* ─────────────────────────────────────────────
   HTML overlay — emoji input panel
   ───────────────────────────────────────────── */
function InputPanel() {
  const { selectedEmojis, addEmoji, removeEmoji, clearEmojis, allEmojis, form } = useData()
  if (form !== 'INPUT') return null

  const cats = [
    { key: 'emotion', label: 'EMOT', icon: '😶', c: '#b85a5a' },
    { key: 'labor', label: 'LABOR', icon: '💻', c: '#b8865a' },
    { key: 'social', label: 'SOCIAL', icon: '💬', c: '#b85a9f' },
    { key: 'loneliness', label: 'SOLO', icon: '🌙', c: '#5a6fb8' },
    { key: 'consumption', label: 'CONSUME', icon: '🛒', c: '#8ab85a' },
    { key: 'transport', label: 'TRANSIT', icon: '🚇', c: '#5a9fb8' },
  ]
  const [tab, setTab] = useState('emotion')
  const filtered = allEmojis.filter(e => (e.urban_layer || 'emotion') === tab)

  return (
    <div style={{
      position: 'fixed', bottom: 0, left: 0, right: 0, zIndex: 20,
      background: 'rgba(6,10,16,0.94)', borderTop: '1px solid rgba(74,143,168,0.15)',
      padding: '8px 16px 12px', pointerEvents: 'auto',
    }}>
      {/* Composer */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6, minHeight: 30, flexWrap: 'wrap' }}>
        {selectedEmojis.length === 0 && (
          <span style={{ fontSize: 9, color: 'rgba(74,143,168,0.25)', fontFamily: 'var(--font-mono)', letterSpacing: 2 }}>
            SELECT GENES TO BEGIN...
          </span>
        )}
        {selectedEmojis.map((e, i) => (
          <span key={i} onClick={() => removeEmoji(i)} title="click to remove" style={{ fontSize: 22, cursor: 'pointer', transition: '0.15s' }}>
            {e.emoji}
          </span>
        ))}
        {selectedEmojis.length > 0 && (
          <span onClick={clearEmojis} style={{ marginLeft: 8, fontSize: 9, color: 'rgba(200,100,100,0.5)', cursor: 'pointer', fontFamily: 'var(--font-mono)' }}>
            CLEAR
          </span>
        )}
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', gap: 1, marginBottom: 4 }}>
        {cats.map(c => (
          <button key={c.key} onClick={() => setTab(c.key)} style={{
            padding: '3px 6px', cursor: 'pointer', fontFamily: 'var(--font-mono)',
            background: tab === c.key ? `${c.c}18` : 'transparent',
            border: 'none', borderBottom: `2px solid ${tab === c.key ? c.c : 'transparent'}`,
            color: tab === c.key ? c.c : 'rgba(200,214,229,0.3)',
            fontSize: 7, letterSpacing: 1, transition: 'all 0.2s ease',
          }}>{c.icon} {c.label}</button>
        ))}
      </div>

      {/* Grid */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 3, maxHeight: 64, overflowY: 'auto' }}>
        {filtered.map((e, i) => (
          <button key={i} onClick={() => addEmoji(e)} style={{
            width: 32, height: 32, fontSize: 16, cursor: 'pointer',
            background: 'rgba(10,14,20,0.5)', border: '1px solid rgba(74,143,168,0.08)',
            borderRadius: 2, display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>{e.emoji}</button>
        ))}
      </div>
    </div>
  )
}

/* ─────────────────────────────────────────────
   HUD
   ───────────────────────────────────────────── */
function HUD() {
  const { form, setForm, selectedEmojis, isTransitioning } = useData()

  return (
    <>
      {/* Top bar */}
      <div style={{
        position: 'fixed', top: 0, left: 0, right: 0, zIndex: 20, height: 40,
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '0 20px', pointerEvents: 'auto',
        borderBottom: '1px solid rgba(74,143,168,0.1)',
        background: 'rgba(6,10,16,0.9)',
      }}>
        <span style={{ fontSize: 16 }}>🧬</span>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          {/* Form dots */}
          {forms.map(f => (
            <button key={f} onClick={() => setForm(f)} disabled={isTransitioning} title={formLabels[f]} style={{
              width: f === form ? 9 : 6, height: f === form ? 9 : 6,
              borderRadius: '50%', border: 'none', cursor: isTransitioning ? 'default' : 'pointer',
              background: f === form ? '#a0d8f0' : 'rgba(74,143,168,0.25)',
              transition: 'all 0.3s ease',
              boxShadow: f === form ? '0 0 6px #a0d8f0' : 'none',
            }} />
          ))}
        </div>
        <span style={{ fontSize: 8, letterSpacing: 2, color: 'rgba(74,143,168,0.5)', fontFamily: 'var(--font-mono)' }}>
          {formLabels[form]} · {selectedEmojis.length}G
        </span>
      </div>

      {/* Advance button */}
      {form !== 'DNA' && selectedEmojis.length > 0 && (
        <button
          onClick={() => {
            const idx = forms.indexOf(form)
            setForm(forms[idx + 1])
          }}
          disabled={isTransitioning}
          style={{
            position: 'fixed', right: 20, top: 48, zIndex: 20, pointerEvents: 'auto',
            padding: '5px 14px', cursor: 'pointer', borderRadius: 3, fontFamily: 'var(--font-mono)',
            background: 'rgba(74,143,168,0.15)', border: '1px solid rgba(74,143,168,0.35)',
            color: '#4a8fa8', fontSize: 9, letterSpacing: 3,
          }}
        >
          {form === 'INPUT' ? 'DECOMPOSE ▸' : '▸ NEXT FORM'}
        </button>
      )}
    </>
  )
}

/* ─────────────────────────────────────────────
   MAIN PAGE
   ───────────────────────────────────────────── */
export default function Page_Universe() {
  return (
    <div style={{ position: 'fixed', inset: 0, background: '#060a10', overflow: 'hidden' }}>
      <Canvas camera={{ position: [0, 2, 13], fov: 50 }} gl={{ antialias: true }} style={{ position: 'absolute', inset: 0 }}>
        <color attach="background" args={['#060a10']} />
        <ambientLight intensity={0.4} />
        <pointLight position={[10, 10, 10]} intensity={1} color="#4a8fa8" />
        <Suspense fallback={null}>
          <SceneContent />
        </Suspense>
      </Canvas>
      <HUD />
      <InputPanel />
    </div>
  )
}
