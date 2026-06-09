import { useMemo, Suspense, useRef, useEffect } from 'react'
import { Canvas } from '@react-three/fiber'
import { OrbitControls, useGLTF } from '@react-three/drei'
import * as THREE from 'three'

interface PageLog { page: number; title: string; dwellTime: number; input?: string }
interface AnalysisData {
  keywords: string[]; emotions: { loneliness: number; fatigue: number; social_connection: number; screen_exposure: number }
  behaviors: string[]; matchedEmojis: string[]
}
interface Props {
  behaviorLog: PageLog[]; currentPageVisitTime: number
  analysisData?: AnalysisData | null; userInput?: string; onNavigate: (page: number) => void
}

function CharacterPointCloud() {
  const gltf = useGLTF('/Character Base.glb')

  const positions = useMemo(() => {
    const baseVerts: THREE.Vector3[] = []
    const geometries: { geo: THREE.BufferGeometry; matrix: THREE.Matrix4 }[] = []

    gltf.scene.traverse((child: any) => {
      if (child.isMesh && child.geometry) {
        const pos = child.geometry.attributes.position
        if (!pos) return
        child.updateWorldMatrix(true, false)
        geometries.push({ geo: child.geometry, matrix: child.matrixWorld.clone() })
        const v = new THREE.Vector3()
        for (let i = 0; i < pos.count; i++) {
          v.fromBufferAttribute(pos, i)
          v.applyMatrix4(child.matrixWorld)
          baseVerts.push(v.clone())
        }
      }
    })

    if (baseVerts.length === 0) return new Float32Array(0)

    const cx = baseVerts.reduce((s, v) => s + v.x, 0) / baseVerts.length
    const cy = baseVerts.reduce((s, v) => s + v.y, 0) / baseVerts.length
    const cz = baseVerts.reduce((s, v) => s + v.z, 0) / baseVerts.length
    const maxDim = Math.max(
      ...baseVerts.map(v => Math.abs(v.y - cy)),
      ...baseVerts.map(v => Math.abs(v.x - cx)),
    )
    const scale = maxDim > 0 ? 2.1 / maxDim : 1

    const centered = (v: THREE.Vector3) => new THREE.Vector3(
      (v.x - cx) * scale, (v.y - cy) * scale, (v.z - cz) * scale,
    )

    const samplesPerGeo = 6000
    const totalSamples = baseVerts.length + geometries.length * samplesPerGeo
    const arr = new Float32Array(totalSamples * 3)
    let writeIdx = 0

    baseVerts.forEach(v => {
      const c = centered(v)
      arr[writeIdx * 3] = c.x; arr[writeIdx * 3 + 1] = c.y; arr[writeIdx * 3 + 2] = c.z
      writeIdx++
    })

    const vA = new THREE.Vector3(); const vB = new THREE.Vector3(); const vC = new THREE.Vector3()
    const worldA = new THREE.Vector3(); const worldB = new THREE.Vector3(); const worldC = new THREE.Vector3()
    const sample = new THREE.Vector3()

    geometries.forEach(({ geo, matrix }) => {
      const pos = geo.attributes.position
      const idxAttr = geo.index
      const triCount = idxAttr ? idxAttr.count / 3 : pos.count / 3

      for (let s = 0; s < samplesPerGeo; s++) {
        const triIdx = Math.floor(Math.random() * triCount)
        const i0 = idxAttr ? idxAttr.getX(triIdx * 3) : triIdx * 3
        const i1 = idxAttr ? idxAttr.getX(triIdx * 3 + 1) : triIdx * 3 + 1
        const i2 = idxAttr ? idxAttr.getX(triIdx * 3 + 2) : triIdx * 3 + 2

        vA.fromBufferAttribute(pos, i0); vB.fromBufferAttribute(pos, i1); vC.fromBufferAttribute(pos, i2)
        worldA.copy(vA).applyMatrix4(matrix)
        worldB.copy(vB).applyMatrix4(matrix)
        worldC.copy(vC).applyMatrix4(matrix)

        let u = Math.random(); let v = Math.random()
        if (u + v > 1) { u = 1 - u; v = 1 - v }
        sample.set(0, 0, 0)
          .addScaledVector(worldA, u)
          .addScaledVector(worldB, v)
          .addScaledVector(worldC, 1 - u - v)

        const c = centered(sample)
        if (writeIdx < totalSamples) {
          arr[writeIdx * 3] = c.x; arr[writeIdx * 3 + 1] = c.y; arr[writeIdx * 3 + 2] = c.z
          writeIdx++
        }
      }
    })

    return arr.slice(0, writeIdx * 3)
  }, [gltf])

  return (
    <points>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial size={0.012} color="#4a8fa8" blending={THREE.AdditiveBlending} depthWrite={false} transparent opacity={0.8} />
    </points>
  )
}

function pageNameCN(title: string): string {
  const map: Record<string, string> = {
    'CIVILIZATION SCAN': '文明扫描',
    'BEHAVIOR INPUT': '行为输入',
    'CIVILIZATION OBSERVE': '文明观测',
    'SEMANTIC COMPRESSION': '语义压缩',
    'DATA TRANSMISSION': '数据传输',
    'URBAN BEHAVIOR SCROLL': '城市行为地图',
    'CIVILIZATION MIRROR': '文明镜像',
  }
  return map[title] || title
}

/* Radar chart (Canvas 2D, right panel) */
function RadarPanel({ values, dwell, logs, visitTime }: { values: number[]; dwell: number; logs: PageLog[]; visitTime: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const S = 240
  const labels = ['孤独感', '疲惫感', '社交度', '屏幕暴露', '参与度']
  const allLogs = [...logs.map(l => ({ ...l, title: pageNameCN(l.title) })), { page: 6, title: '文明镜像', dwellTime: visitTime }]

  useEffect(() => {
    const c = ref.current; if (!c) return
    const ctx = c.getContext('2d'); if (!ctx) return
    c.width = S; c.height = S
    let raf = 0; const start = performance.now()
    const draw = (now: number) => {
      const t = Math.min(1, (now - start) / 1200)
      const ease = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
      ctx.clearRect(0, 0, S, S)
      const cx = S / 2; const cy = S / 2; const r = S * 0.32; const n = labels.length
      for (let ring = 1; ring <= 3; ring++) {
        ctx.beginPath()
        for (let i = 0; i <= n; i++) {
          const a = (Math.PI * 2 * i) / n - Math.PI / 2
          const x = cx + Math.cos(a) * r * (ring / 3); const y = cy + Math.sin(a) * r * (ring / 3)
          i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)
        }
        ctx.closePath(); ctx.strokeStyle = `rgba(74,143,168,${0.05 + ring * 0.05})`; ctx.lineWidth = 0.8; ctx.stroke()
      }
      for (let i = 0; i < n; i++) {
        const a = (Math.PI * 2 * i) / n - Math.PI / 2
        ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r)
        ctx.strokeStyle = 'rgba(74,143,168,0.08)'; ctx.stroke()
      }
      ctx.beginPath()
      for (let i = 0; i < n; i++) {
        const a = (Math.PI * 2 * i) / n - Math.PI / 2
        const x = cx + Math.cos(a) * r * (values[i] / 100) * ease; const y = cy + Math.sin(a) * r * (values[i] / 100) * ease
        i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)
      }
      ctx.closePath(); ctx.fillStyle = 'rgba(74,143,168,0.15)'; ctx.fill()
      ctx.strokeStyle = 'rgba(74,143,168,0.55)'; ctx.lineWidth = 1.5; ctx.stroke()
      for (let i = 0; i < n; i++) {
        const a = (Math.PI * 2 * i) / n - Math.PI / 2
        const vx = cx + Math.cos(a) * r * (values[i] / 100) * ease; const vy = cy + Math.sin(a) * r * (values[i] / 100) * ease
        ctx.beginPath(); ctx.arc(vx, vy, 3, 0, Math.PI * 2); ctx.fillStyle = '#4a8fa8'; ctx.fill()
        const lx = cx + Math.cos(a) * (r + 18); const ly = cy + Math.sin(a) * (r + 18)
        ctx.fillStyle = 'rgba(200,214,229,0.35)'; ctx.font = '7px monospace'
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(labels[i], lx, ly)
      }
      if (t < 1) raf = requestAnimationFrame(draw)
    }
    raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
  }, [values])

  return (
    <div style={{
      display: 'flex', flexDirection: 'column', gap: '20px',
      padding: '28px 30px',
      background: 'rgba(10,18,28,0.7)',
      border: '1px solid rgba(74,143,168,0.15)',
      borderRadius: '6px',
      backdropFilter: 'blur(10px)',
      animation: 'fadeIn 1s ease',
    }}>
      {/* Title */}
      <div style={{ textAlign: 'center' }}>
        <div style={{ fontSize: '13px', letterSpacing: '6px', color: '#5aa8c0', fontFamily: 'var(--font-mono)', fontWeight: 300, textShadow: '0 0 30px rgba(74,143,168,0.4)' }}>
          YOU HAVE BEEN OBSERVED.
        </div>
        <div style={{ fontSize: '8px', letterSpacing: '3px', color: '#4a8fa8', opacity: 0.5, fontFamily: 'var(--font-mono)', marginTop: '8px' }}>
          行为判词
        </div>
        <div style={{ fontSize: '11px', lineHeight: '1.7', color: '#c8d6e5', opacity: 0.7, fontStyle: 'italic', maxWidth: '380px', margin: '10px auto 0' }}>
          &ldquo;受试者表现出显著的观察性疏离。行为标记表明其认知偏好倾向于监视而非参与。&rdquo;
        </div>
      </div>

      {/* Radar + Log row */}
      <div style={{ display: 'flex', gap: '30px', alignItems: 'flex-start', justifyContent: 'center' }}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px' }}>
          <div style={{ fontSize: '8px', letterSpacing: '3px', color: '#4a8fa8', opacity: 0.4, fontFamily: 'var(--font-mono)' }}>
            行为画像
          </div>
          <canvas ref={ref} style={{ width: S, height: S, filter: 'drop-shadow(0 0 16px rgba(74,143,168,0.25))' }} />
          <div style={{ fontSize: '8px', color: '#4a8fa8', opacity: 0.4, fontFamily: 'var(--font-mono)' }}>
            总观测时长: {dwell}s
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '3px', minWidth: '200px' }}>
          <div style={{ fontSize: '8px', letterSpacing: '3px', color: '#4a8fa8', opacity: 0.4, marginBottom: '10px', fontFamily: 'var(--font-mono)' }}>
            观测日志
          </div>
          {allLogs.map((l, i) => (
            <div key={i} style={{
              fontSize: '9px', letterSpacing: '1.5px', color: '#7ab8d0', opacity: 0.5,
              fontFamily: 'var(--font-mono)', padding: '4px 0',
              borderBottom: '1px solid rgba(74,143,168,0.06)',
              display: 'flex', justifyContent: 'space-between', gap: '14px',
            }}>
              <span>P{String(l.page + 1).padStart(2, '0')} {l.title}</span>
              <span style={{ opacity: 0.5 }}>{l.dwellTime}s</span>
            </div>
          ))}
        </div>
      </div>
      <style>{'@keyframes fadeIn { from { opacity:0; } to { opacity:1; } }'}</style>
    </div>
  )
}

export default function Page06_Mirror({ behaviorLog, currentPageVisitTime, analysisData, onNavigate }: Props) {
  const totalDwell = [...behaviorLog, { page: 6, title: 'MIRROR', dwellTime: currentPageVisitTime }].reduce((s, l) => s + l.dwellTime, 0)
  const emotions = analysisData?.emotions ?? { loneliness: 40, fatigue: 50, social_connection: 30, screen_exposure: 60 }
  const radarValues = [emotions.loneliness, emotions.fatigue, emotions.social_connection, emotions.screen_exposure, Math.min(100, Math.round((totalDwell / 300) * 100))]


  return (
    <div style={{ width: '100vw', height: '100vh', background: '#060a10', display: 'flex', overflow: 'hidden' }}>
      {/* Left: 3D model point cloud */}
      <div style={{ flex: '0 0 48%', height: '100%', position: 'relative' }}>
        <Canvas camera={{ position: [0, 0.3, 5.5], fov: 50 }} gl={{ antialias: true }}>
          <color attach="background" args={['#060a10']} />
          <ambientLight intensity={0.5} />
          <pointLight position={[3, 2, 3]} intensity={1.2} color="#4a8fa8" />
          <pointLight position={[-3, -1, -2]} intensity={0.6} color="#2a5f78" />
          <Suspense fallback={null}>
            <CharacterPointCloud />
          </Suspense>
          <OrbitControls enablePan={false} autoRotate autoRotateSpeed={0.9} minDistance={2} maxDistance={7} target={[0, 0, 0]} />
        </Canvas>
        {/* Model label */}
        <div style={{ position: 'absolute', bottom: '16px', left: '50%', transform: 'translateX(-50%)', zIndex: 5, fontSize: '8px', letterSpacing: '3px', color: 'rgba(74,143,168,0.3)', fontFamily: 'var(--font-mono)', pointerEvents: 'none' }}>
          受试者 · 点云重建
        </div>
      </div>

      {/* Divider */}
      <div style={{ width: '1px', height: '100%', background: 'linear-gradient(to bottom, transparent 10%, rgba(74,143,168,0.15) 50%, transparent 90%)' }} />

      {/* Right: Radar + Data panel */}
      <div style={{ flex: '1', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '40px 30px', overflow: 'hidden' }}>
        <RadarPanel values={radarValues} dwell={totalDwell} logs={behaviorLog} visitTime={currentPageVisitTime} />
      </div>

      {/* Ghost text overlay */}
      <div style={{
        position: 'fixed', bottom: '40px', left: '50%', transform: 'translateX(-50%)',
        zIndex: 5, opacity: 0.04, pointerEvents: 'none', transition: 'opacity 3s ease',
      }}>
        <div style={{ fontSize: '10px', letterSpacing: '4px', color: '#c8d6e5', fontFamily: 'var(--font-mono)' }}>
          but the symbols remained.
        </div>
      </div>
    </div>
  )
}
