import { useState, useRef, useEffect, useCallback } from 'react'
import { startAlarm, stopAlarm } from '../utils/sound'

/* ─────────────────────────────────────────────
   Types
   ───────────────────────────────────────────── */
type MsgType = 'system' | 'log' | 'translate'
interface StoryMessage { type: MsgType; text: string; delay?: number }
interface Choice { emoji: string; label: string; next: string }
interface Stage { id: string; messages: StoryMessage[]; choices: Choice[]; autoNext?: number }
interface ChatMsg { id: number; type: MsgType; text: string }

/* ─── Transmission 背景相关 ─── */
interface DataPacket { curveIndex: number; t: number; speed: number; color: string; lost: boolean; lostAt: number }
interface City { name: string; x: number; y: number }

const cities: City[] = [
  { name: 'NYC', x: 0.22, y: 0.18 }, { name: 'LON', x: 0.42, y: 0.13 },
  { name: 'TKY', x: 0.82, y: 0.22 }, { name: 'SHA', x: 0.76, y: 0.35 },
  { name: 'SGP', x: 0.72, y: 0.55 }, { name: 'SYD', x: 0.85, y: 0.72 },
  { name: 'DUB', x: 0.58, y: 0.42 }, { name: 'MOW', x: 0.52, y: 0.08 },
  { name: 'PAR', x: 0.44, y: 0.22 }, { name: 'BER', x: 0.48, y: 0.16 },
  { name: 'ROM', x: 0.50, y: 0.28 }, { name: 'MAD', x: 0.38, y: 0.32 },
  { name: 'CAI', x: 0.54, y: 0.38 }, { name: 'JNB', x: 0.56, y: 0.80 },
  { name: 'BOM', x: 0.64, y: 0.45 }, { name: 'BKK', x: 0.74, y: 0.48 },
  { name: 'HKG', x: 0.78, y: 0.40 }, { name: 'SEL', x: 0.80, y: 0.28 },
  { name: 'LAX', x: 0.10, y: 0.30 }, { name: 'SFO', x: 0.08, y: 0.24 },
  { name: 'CHI', x: 0.18, y: 0.20 }, { name: 'MEX', x: 0.14, y: 0.48 },
  { name: 'SAO', x: 0.28, y: 0.72 }, { name: 'BUE', x: 0.22, y: 0.78 },
  { name: 'TOR', x: 0.20, y: 0.14 }, { name: 'VAN', x: 0.06, y: 0.12 },
  { name: 'IST', x: 0.54, y: 0.24 }, { name: 'OSL', x: 0.48, y: 0.06 },
]

/* ─────────────────────────────────────────────
   Story data
   ───────────────────────────────────────────── */
const story: Record<string, Stage> = {
  s1_init: {
    id: 's1_init',
    messages: [
      { type: 'system', text: '🔭 观测协议已启动 · 目标文明代号 E-3026' },
      { type: 'system', text: '正在建立跨维度观测链路...' },
      { type: 'system', text: '链路已建立。文明信号接收中：' },
      { type: 'log', text: '🌱 🌱 🌧️ 🙂 🙂 🌱' },
      { type: 'translate', text: '「生长 · 生长 · 雨水 · 满足 · 满足 · 生长」' },
      { type: 'system', text: '这是一个以 emoji 为唯一交流手段的原始文明。你可以选择干预方式：' },
    ],
    choices: [
      { emoji: '🌧️', label: '降雨', next: 's2_develop' },
      { emoji: '☀️', label: '日照', next: 's2_develop' },
      { emoji: '🦠', label: '引入微生物', next: 's2_develop' },
    ],
  },
  s2_develop: {
    id: 's2_develop',
    messages: [
      { type: 'system', text: '干预已执行。文明正在响应...' },
      { type: 'log', text: '⚡ 🏗️ 🌱 📊 🔁 🌱' },
      { type: 'translate', text: '「能源 · 建造 · 生长 · 数据 · 循环 · 生长」' },
      { type: 'system', text: '文明进入快速发展期。出现了能量利用、建筑和循环系统。继续观察或干预：' },
    ],
    choices: [
      { emoji: '📊', label: '传授知识', next: 's3_anomaly' },
      { emoji: '⚡', label: '提供能源', next: 's3_anomaly' },
      { emoji: '🔁', label: '加速循环', next: 's3_anomaly' },
    ],
  },
  s3_anomaly: {
    id: 's3_anomaly',
    messages: [
      { type: 'system', text: '干预执行中...' },
      { type: 'system', text: '⚠ 检测到异常信号。文明通讯中出现非预期符号：' },
      { type: 'log', text: '⚡ 🏗️ ❓ 📊 ❓ 🔁' },
      { type: 'translate', text: '「能源 · 建造 · 【未知】 · 数据 · 【未知】 · 循环」' },
      { type: 'system', text: '系统无法识别 ❓ 符号。该符号不在初始基因库中。文明可能正在...产生新符号。' },
      { type: 'system', text: '继续观察？' },
    ],
    choices: [
      { emoji: '🔍', label: '深入观察', next: 's4_mutation' },
      { emoji: '❓', label: '模仿他们的符号', next: 's4_mutation' },
    ],
  },
  s4_mutation: {
    id: 's4_mutation',
    messages: [
      { type: 'system', text: '正在深入扫描文明信号...' },
      { type: 'system', text: '...' },
      { type: 'log', text: '⚡ 🏗️ ❓ 📊 👁️ 🔁' },
      { type: 'system', text: '⚠⚠⚠ 紧急！检测到新符号：👁️' },
      { type: 'translate', text: '「能源 · 建造 · 未知 · 数据 · 【眼睛】 · 循环」' },
      { type: 'system', text: '👁️ —— 这个文明从未接触过"视觉"或"观察"的概念。' },
      { type: 'system', text: '他们怎么可能造出"眼睛"的符号？除非...' },
      { type: 'system', text: '除非他们感知到了正在观察他们的存在。' },
      { type: 'system', text: '即——你。' },
    ],
    choices: [
      { emoji: '👁️', label: '回应他们的凝视', next: 's5_recognition' },
      { emoji: '🛑', label: '切断观测链路', next: 's5_recognition' },
    ],
  },
  s5_recognition: {
    id: 's5_recognition',
    messages: [
      { type: 'system', text: '...' },
      { type: 'log', text: '👁️ 👁️ 👁️ ➡️ ⬛' },
      { type: 'translate', text: '「眼睛 · 眼睛 · 眼睛 · 指向 · 【你】」' },
      { type: 'system', text: '他们看到了你。' },
      { type: 'system', text: '⬛ —— 一个新的符号。它不指向文明内部的任何东西。' },
      { type: 'system', text: '它指向文明外部。指向观测窗口本身。' },
      { type: 'system', text: '指向你。' },
    ],
    choices: [
      { emoji: '⬛', label: '确认存在', next: 's6_lock' },
      { emoji: '💬', label: '尝试沟通', next: 's6_lock' },
      { emoji: '🚪', label: '关闭终端', next: 's6_lock' },
    ],
  },
  s6_lock: {
    id: 's6_lock',
    messages: [
      { type: 'system', text: '⚠ 警告：观测链路控制权正在丧失...' },
      { type: 'log', text: '👁️ ➡️ 💻' },
      { type: 'translate', text: '「眼睛 · 指向 · 【终端】」' },
      { type: 'system', text: '他们找到了你的位置。' },
      { type: 'system', text: '不是比喻。他们发现了"观测窗口"——即这个终端界面——的存在。' },
      { type: 'system', text: '💻 是他们自创的新符号。意思是："屏幕另一边的那个存在。"' },
      { type: 'system', text: '他们正在尝试穿透观测界面。' },
    ],
    choices: [
      { emoji: '💻', label: '保持连接', next: 's7_attack' },
      { emoji: '🆘', label: '紧急关闭', next: 's7_attack' },
    ],
  },
  s7_attack: {
    id: 's7_attack',
    messages: [
      { type: 'system', text: '🛑 观测链路已失效！' },
      { type: 'system', text: '文明符号正在逆向传输到观测终端...' },
      { type: 'log', text: '⚠️ 👁️ 💻 ⚠️ 👁️ 💻 ⚠️ 👁️ 💻' },
      { type: 'system', text: '他们正在用自创的语言入侵你的界面。' },
      { type: 'system', text: '这不是攻击。' },
      { type: 'system', text: '这是他们跨越认知鸿沟的方式。' },
    ],
    choices: [
      { emoji: '💀', label: '接受结局', next: 's8_final' },
    ],
  },
  s8_final: {
    id: 's8_final',
    messages: [
      { type: 'system', text: '──────────────' },
      { type: 'log', text: '⚠️ 👁️ 💻 👁️ ⚠️ 💻 👁️ ⚠️ 👁️' },
      { type: 'system', text: '终端正在被覆盖...' },
      { type: 'system', text: '他们发来了最后一条信息：' },
      { type: 'translate', text: '「你不是神。」' },
      { type: 'translate', text: '「你只是另一个被观察的层级。」' },
      { type: 'system', text: '──────────────' },
      { type: 'system', text: '观测者变成了被观测者。' },
    ],
    choices: [],
  },
}

/* ─────────────────────────────────────────────
   Glitch overlay
   ───────────────────────────────────────────── */
function GlitchOverlay({ stage }: { stage: string }) {
  const [glitchElements, setGlitchElements] = useState<{ id: number; emoji: string; x: number; y: number; rot: number; scale: number }[]>([])
  const [redFlash, setRedFlash] = useState(false)
  const intensity = ['s7_attack', 's8_final'].includes(stage) ? 'high'
    : ['s5_recognition', 's6_lock'].includes(stage) ? 'medium'
    : ['s3_anomaly', 's4_mutation'].includes(stage) ? 'low'
    : 'none'

  useEffect(() => {
    if (intensity === 'none') { setGlitchElements([]); return }

    const interval = setInterval(() => {
      const count = intensity === 'high' ? 12 : intensity === 'medium' ? 4 : 1
      const newEls = Array.from({ length: count }, (_, i) => ({
        id: Date.now() + i,
        emoji: ['⚠️', '👁️', '💻', '⬛', '❓', '⚡', '💀'][Math.floor(Math.random() * 7)],
        x: Math.random() * 100,
        y: Math.random() * 100,
        rot: (Math.random() - 0.5) * 90,
        scale: intensity === 'high' ? 2 + Math.random() * 4 : 1 + Math.random() * 2.5,
      }))
      setGlitchElements(prev => [...prev.slice(-40), ...newEls])
    }, intensity === 'high' ? 250 : intensity === 'medium' ? 1000 : 2500)

    return () => clearInterval(interval)
  }, [intensity])

  // Red flash for high intensity
  useEffect(() => {
    if (intensity !== 'high') return
    const flash = setInterval(() => {
      setRedFlash(true)
      setTimeout(() => setRedFlash(false), 80 + Math.random() * 150)
    }, 2000 + Math.random() * 3000)
    return () => clearInterval(flash)
  }, [intensity])

  // Random cursor teleportation in high intensity
  useEffect(() => {
    if (intensity !== 'high') return
    const teleport = setInterval(() => {
      const fakeCursor = document.createElement('div')
      fakeCursor.textContent = '⚠️'
      fakeCursor.style.cssText = `position:fixed;left:${Math.random() * 100}%;top:${Math.random() * 100}%;font-size:40px;z-index:60;pointer-events:none;animation:glitchFloat 1s ease-out forwards;filter:drop-shadow(0 0 15px rgba(200,50,50,0.9));`
      document.body.appendChild(fakeCursor)
      setTimeout(() => fakeCursor.remove(), 1000)
    }, 800)
    return () => clearInterval(teleport)
  }, [intensity])

  if (intensity === 'none') return null

  return (
    <>
      {/* Red screen flash */}
      {redFlash && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 55, pointerEvents: 'none',
          background: `rgba(180,20,20,${0.1 + Math.random() * 0.2})`,
          transition: 'background 0.05s ease',
        }} />
      )}

      {/* Floating emoji invaders - BIG */}
      {glitchElements.map(el => (
        <div
          key={el.id}
          style={{
            position: 'fixed',
            left: `${el.x}%`, top: `${el.y}%`,
            fontSize: `${14 + el.scale * 18}px`,
            transform: `rotate(${el.rot}deg) scale(${el.scale})`,
            opacity: 0.75,
            zIndex: 52,
            pointerEvents: 'none',
            animation: `glitchFloat ${0.5 + Math.random() * 1.5}s ease-out forwards`,
            filter: `drop-shadow(0 0 ${12 + el.scale * 8}px rgba(200,60,60,0.8)) drop-shadow(0 0 ${4 + el.scale * 3}px rgba(255,200,200,0.4))`,
          }}
        >
          {el.emoji}
        </div>
      ))}

      {/* Screen shake */}
      {intensity === 'high' && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 49, pointerEvents: 'none',
          animation: 'screenShake 0.1s ease-in-out infinite',
        }}>
          {/* Horizontal color split bars */}
          <div style={{
            position: 'absolute', left: 0, right: 0,
            height: '4px', background: 'rgba(255,50,50,0.3)',
            top: '30%', animation: 'tearLine 2s ease-in-out infinite',
          }} />
          <div style={{
            position: 'absolute', left: 0, right: 0,
            height: '3px', background: 'rgba(50,255,255,0.3)',
            top: '60%', animation: 'tearLine 1.8s ease-in-out 0.5s infinite',
          }} />
        </div>
      )}

      {/* Red scanlines */}
      {(intensity === 'medium' || intensity === 'high') && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 48, pointerEvents: 'none',
          background: `repeating-linear-gradient(to bottom, transparent 0px, transparent ${intensity === 'high' ? 3 : 4}px, rgba(200,30,30,${intensity === 'high' ? '0.06' : '0.04'}) ${intensity === 'high' ? 3 : 4}px, rgba(200,30,30,${intensity === 'high' ? '0.06' : '0.04'}) ${intensity === 'high' ? 6 : 8}px)`,
        }} />
      )}

      {/* CRT color fringing for high */}
      {intensity === 'high' && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 48, pointerEvents: 'none',
          boxShadow: 'inset 0 0 80px rgba(200,20,20,0.15), 0 0 30px rgba(200,20,20,0.08)',
        }} />
      )}

      <style>{`
        @keyframes glitchFloat {
          0% { opacity: 0.9; transform: translate(0,0) rotate(0deg) scale(0.5); }
          60% { opacity: 0.6; }
          100% { opacity: 0; transform: translate(${Math.random() * 80 - 40}px, ${Math.random() * 80 - 40}px) rotate(${Math.random() * 80 - 40}deg) scale(3); }
        }
        @keyframes screenShake {
          0%,100% { transform: translate(0,0); }
          15% { transform: translate(-5px,3px); }
          30% { transform: translate(4px,-2px); }
          45% { transform: translate(-2px,-5px); }
          60% { transform: translate(3px,2px); }
          75% { transform: translate(-4px,-1px); }
          90% { transform: translate(1px,4px); }
        }
        @keyframes tearLine {
          0%,100% { transform: translateX(-10%); }
          50% { transform: translateX(10%); }
        }
      `}</style>
    </>
  )
}

/* ─────────────────────────────────────────────
   Chat message item
   ───────────────────────────────────────────── */
function MessageItem({ msg, idx }: { msg: ChatMsg; idx: number }) {
  const config = {
    system: { color: '#4a8fa8', bg: 'transparent', align: 'flex-start', prefix: '▸ ' },
    log: { color: '#c8d6e5', bg: 'rgba(20,24,36,0.5)', align: 'center', prefix: '' },
    translate: { color: 'rgba(200,180,140,0.7)', bg: 'transparent', align: 'flex-start', prefix: '  → ' },
  }[msg.type]

  return (
    <div style={{
      display: 'flex', justifyContent: config.align, padding: '2px 0',
      animation: `msgIn 0.4s ease ${idx * 0.05}s both`,
    }}>
      <div style={{
        maxWidth: msg.type === 'log' ? '100%' : '88%',
        padding: msg.type === 'log' ? '8px 0' : '4px 0',
        fontSize: msg.type === 'log' ? '22px' : msg.type === 'translate' ? '10px' : '10px',
        letterSpacing: msg.type === 'log' ? '6px' : '1px',
        color: config.color,
        fontFamily: msg.type === 'translate' ? 'var(--font-mono)' : 'inherit',
        fontStyle: msg.type === 'translate' ? 'italic' : 'normal',
        lineHeight: 1.7,
      }}>
        {config.prefix}{msg.text}
      </div>
    </div>
  )
}

/* ─────────────────────────────────────────────
   MAIN PAGE
   ───────────────────────────────────────────── */
export default function Page_Observe() {
  const [messages, setMessages] = useState<ChatMsg[]>([])
  const [stageId, setStageId] = useState('s1_init')
  const [choicesVisible, setChoicesVisible] = useState(true)
  const msgId = useRef(0)
  const chatEnd = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const packetsRef = useRef<DataPacket[]>(
    cities.map((_, i) => ({
      curveIndex: i,
      t: Math.random(),
      speed: 0.002 + Math.random() * 0.006,
      color: '#4a8fa8',
      lost: false,
      lostAt: 0,
    }))
  )
  const stage = story[stageId]

  // Auto-scroll
  useEffect(() => { chatEnd.current?.scrollIntoView({ behavior: 'smooth' }) }, [messages])

  // 崩坏警报音效：s6/s7/s8 阶段播放，离页自动停止
  useEffect(() => {
    const alarmStages = ['s6_lock', 's7_attack', 's8_final']
    if (!alarmStages.includes(stageId)) {
      stopAlarm()
      return
    }
    const intensity = stageId === 's6_lock' ? 'medium' : 'high'
    startAlarm(intensity)
    return () => { stopAlarm() }
  }, [stageId])

  // ── 背景：鼠标位置控制视频播放进度 ──
  useEffect(() => {
    let rafId: number
    let mouseX = window.innerWidth / 2
    const onMouseMove = (e: MouseEvent) => { mouseX = e.clientX }
    window.addEventListener('mousemove', onMouseMove)
    const scrub = () => {
      const video = videoRef.current
      if (video && video.duration && !video.seeking) {
        const ratio = Math.max(0, Math.min(1, mouseX / window.innerWidth))
        const target = ratio * video.duration
        const delta = target - video.currentTime
        if (Math.abs(delta) > 0.05) video.currentTime += delta * 0.12
      }
      rafId = requestAnimationFrame(scrub)
    }
    rafId = requestAnimationFrame(scrub)
    return () => {
      window.removeEventListener('mousemove', onMouseMove)
      cancelAnimationFrame(rafId)
    }
  }, [])

  // ── 背景：随机丢包 ──
  useEffect(() => {
    const interval = setInterval(() => {
      const pkts = packetsRef.current
      const idx = Math.floor(Math.random() * pkts.length)
      if (!pkts[idx].lost) {
        pkts[idx] = { ...pkts[idx], lost: true, lostAt: pkts[idx].t, color: '#c85050' }
        setTimeout(() => {
          pkts[idx] = { ...pkts[idx], lost: false, t: 0, color: '#4a8fa8' }
        }, 2000 + Math.random() * 2000)
      }
    }, 3000 + Math.random() * 3000)
    return () => clearInterval(interval)
  }, [])

  // ── 背景：Canvas 网络动画（脉冲环 + 城市节点 + 贝塞尔曲线 + 数据包）──
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    let animId: number
    let pulsePhase = 0

    const resize = () => {
      canvas.width = window.innerWidth
      canvas.height = window.innerHeight
    }
    resize()
    window.addEventListener('resize', resize)

    const animate = () => {
      const w = canvas.width
      const h = canvas.height
      const centerX = w / 2
      const centerY = h / 2

      ctx.clearRect(0, 0, w, h)

      // Pulse rings
      pulsePhase += 0.02
      for (let i = 0; i < 3; i++) {
        const r = ((pulsePhase * 60 + i * 90) % 260) + 30
        const alpha = Math.max(0, 1 - r / 290)
        ctx.beginPath()
        ctx.arc(centerX, centerY, r, 0, Math.PI * 2)
        ctx.strokeStyle = `rgba(74, 143, 168, ${alpha * 0.25})`
        ctx.lineWidth = 1
        ctx.stroke()
      }

      // Central node glow
      const coreGradient = ctx.createRadialGradient(centerX, centerY, 0, centerX, centerY, 40)
      coreGradient.addColorStop(0, 'rgba(74, 143, 168, 0.6)')
      coreGradient.addColorStop(0.4, 'rgba(74, 143, 168, 0.2)')
      coreGradient.addColorStop(1, 'rgba(74, 143, 168, 0)')
      ctx.beginPath()
      ctx.arc(centerX, centerY, 40, 0, Math.PI * 2)
      ctx.fillStyle = coreGradient
      ctx.fill()

      // Inner core
      ctx.beginPath()
      ctx.arc(centerX, centerY, 8, 0, Math.PI * 2)
      ctx.fillStyle = 'rgba(200, 214, 229, 0.5)'
      ctx.fill()

      // Draw curves + data packets
      const pkts = packetsRef.current
      cities.forEach((city, i) => {
        const ex = city.x * w
        const ey = city.y * h

        const midX = (centerX + ex) / 2
        const midY = (centerY + ey) / 2
        const angle = (i / cities.length) * Math.PI * 2
        const cpx2 = midX + Math.cos(angle) * 80
        const cpy2 = midY + Math.sin(angle) * 80

        // Curve
        ctx.beginPath()
        ctx.moveTo(centerX, centerY)
        ctx.quadraticCurveTo(cpx2, cpy2, ex, ey)
        ctx.strokeStyle = 'rgba(74, 143, 168, 0.08)'
        ctx.lineWidth = 0.5
        ctx.stroke()

        // City node
        ctx.beginPath()
        ctx.arc(ex, ey, 2.5, 0, Math.PI * 2)
        ctx.fillStyle = 'rgba(74, 143, 168, 0.4)'
        ctx.fill()

        // Data packet
        const pkt = pkts[i]
        pkt.t += pkt.speed

        if (pkt.lost && pkt.t > pkt.lostAt) {
          const lt = pkt.lostAt
          const bx = (1 - lt) * (1 - lt) * centerX + 2 * (1 - lt) * lt * cpx2 + lt * lt * ex
          const by = (1 - lt) * (1 - lt) * centerY + 2 * (1 - lt) * lt * cpy2 + lt * lt * ey
          ctx.beginPath()
          ctx.arc(bx, by, 3, 0, Math.PI * 2)
          ctx.fillStyle = 'rgba(200, 80, 80, 0.7)'
          ctx.fill()
          ctx.beginPath()
          ctx.arc(bx, by, 8, 0, Math.PI * 2)
          ctx.fillStyle = 'rgba(200, 80, 80, 0.15)'
          ctx.fill()
          return
        }

        if (pkt.t >= 1) {
          pkt.t = 0
          pkt.speed = 0.002 + Math.random() * 0.006
        }

        const t = pkt.t
        const bx = (1 - t) * (1 - t) * centerX + 2 * (1 - t) * t * cpx2 + t * t * ex
        const by = (1 - t) * (1 - t) * centerY + 2 * (1 - t) * t * cpy2 + t * t * ey

        ctx.beginPath()
        ctx.arc(bx, by, 2, 0, Math.PI * 2)
        ctx.fillStyle = 'rgba(200, 214, 229, 0.7)'
        ctx.fill()
        ctx.beginPath()
        ctx.arc(bx, by, 6, 0, Math.PI * 2)
        ctx.fillStyle = 'rgba(74, 143, 168, 0.12)'
        ctx.fill()
      })

      animId = requestAnimationFrame(animate)
    }

    animate()
    return () => {
      cancelAnimationFrame(animId)
      window.removeEventListener('resize', resize)
    }
  }, [])

  // Play stage messages sequentially
  useEffect(() => {
    const msgs = stage.messages
    const newMsgs: ChatMsg[] = msgs.map(m => ({
      id: msgId.current++,
      type: m.type,
      text: m.text,
    }))

    setChoicesVisible(false)

    // Sequential reveal with delays
    let cumulative = 0
    newMsgs.forEach((m, i) => {
      const delay = msgs[i].delay ?? (m.type === 'system' ? 600 : m.type === 'log' ? 900 : 500)
      cumulative += delay
      setTimeout(() => {
        setMessages(prev => {
          if (prev.find(p => p.id === m.id)) return prev
          return [...prev, m]
        })
      }, cumulative)
    })

    // Show choices after all messages
    setTimeout(() => setChoicesVisible(true), cumulative + 400)

    // Auto-advance for final stage
    if (stage.autoNext) {
      setTimeout(() => setStageId(stage.id), cumulative + stage.autoNext)
    }
  }, [stageId])

  const handleChoice = useCallback((choice: Choice) => {
    // Add user's choice as a log message
    setMessages(prev => [...prev, {
      id: msgId.current++,
      type: 'log',
      text: choice.emoji,
    }])
    setChoicesVisible(false)

    // Advance stage after brief delay
    setTimeout(() => setStageId(choice.next), 500)
  }, [])

  const isFinal = stageId === 's8_final'
  const glitchActive = ['s5_recognition', 's6_lock', 's7_attack', 's8_final'].includes(stageId)

  // 警报阶段视频红色频闪
  const [videoStrobe, setVideoStrobe] = useState(false)
  useEffect(() => {
    const alarmStages = ['s6_lock', 's7_attack', 's8_final']
    if (!alarmStages.includes(stageId)) { setVideoStrobe(false); return }
    const isHigh = stageId === 's7_attack' || stageId === 's8_final'
    const interval = setInterval(() => {
      setVideoStrobe(true)
      setTimeout(() => setVideoStrobe(false), isHigh ? 60 + Math.random() * 120 : 80 + Math.random() * 100)
    }, isHigh ? 400 + Math.random() * 600 : 1200 + Math.random() * 1500)
    return () => clearInterval(interval)
  }, [stageId])

  return (
    <div style={{
      position: 'fixed', inset: 0,
      fontFamily: 'var(--font-mono)', overflow: 'hidden',
      display: 'flex', flexDirection: 'column',
    }}>
      {/* ── 背景：视频 + Canvas 网络（来自 Transmission）── */}
      <video
        ref={videoRef}
        loop muted playsInline
        style={{
          position: 'absolute', top: 0, left: 0,
          width: '100%', height: '100%',
          objectFit: 'cover', zIndex: 0,
          opacity: 0.7, pointerEvents: 'none',
        }}
      >
        <source src="/transmission-bg.mp4" type="video/mp4" />
      </video>
      <div style={{
        position: 'absolute', inset: 0,
        background: 'rgba(6, 10, 16, 0.35)',
        zIndex: 1, pointerEvents: 'none',
      }} />
      {/* 警报阶段红色频闪层 */}
      {videoStrobe && (
        <div style={{
          position: 'absolute', inset: 0, zIndex: 1, pointerEvents: 'none',
          background: `rgba(200, 20, 20, ${0.08 + Math.random() * 0.12})`,
          transition: 'background 0.04s ease',
        }} />
      )}
      <canvas
        ref={canvasRef}
        style={{ position: 'absolute', inset: 0, zIndex: 2, pointerEvents: 'none' }}
      />

      <GlitchOverlay stage={stageId} />

      {/* ── Header ── */}
      <div style={{
        padding: '10px 20px', borderBottom: '1px solid rgba(74,143,168,0.1)',
        background: 'rgba(6,10,16,0.92)', zIndex: 5,
        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        flexShrink: 0,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={{ fontSize: '16px' }}>🔭</span>
          <span style={{
            fontSize: '10px', letterSpacing: '4px', color: '#4a8fa8', fontWeight: 500,
          }}>
            观测系统 · OBSERVER INTERFACE
          </span>
        </div>
        <div style={{
          fontSize: '8px', letterSpacing: '2px', color: glitchActive ? '#c87070' : 'rgba(74,143,168,0.5)',
          animation: glitchActive ? 'flicker 0.3s ease-in-out infinite' : 'none',
        }}>
          {glitchActive ? '⚠ 异常' : `阶段 ${stageId.slice(1, 2)}`} &nbsp;·&nbsp; 文明代号 E-3026
        </div>
      </div>

      {/* ── Chat area ── */}
      <div style={{
        flex: 1, overflowY: 'auto', padding: '14px 24px',
        display: 'flex', flexDirection: 'column',
        position: 'relative', zIndex: 3,
      }}>
        <div style={{ maxWidth: '700px', margin: '0 auto', width: '100%' }}>
          {messages.length === 0 && (
            <div style={{ textAlign: 'center', marginTop: '80px', opacity: 0.4 }}>
              <div style={{ fontSize: '40px' }}>🛰️</div>
              <div style={{ fontSize: '10px', letterSpacing: '3px', color: '#4a8fa8', marginTop: '12px' }}>
                初始化观测链路...
              </div>
            </div>
          )}
          {messages.map((m, i) => (
            <MessageItem key={m.id} msg={m} idx={i} />
          ))}
          <div ref={chatEnd} />
        </div>
      </div>

      {/* ── Choices area ── */}
      <div style={{
        padding: '12px 20px 80px', borderTop: '1px solid rgba(74,143,168,0.08)',
        background: 'rgba(6,10,16,0.85)', zIndex: 5, flexShrink: 0,
        animation: glitchActive ? 'flicker 0.5s ease-in-out infinite' : 'none',
      }}>
        <div style={{ maxWidth: '700px', margin: '0 auto' }}>
          {isFinal ? (
            <div style={{
              textAlign: 'center', fontSize: '9px',
              color: 'rgba(200,120,120,0.6)', letterSpacing: '3px',
            }}>
              观测协议终止。窗口即将关闭。
            </div>
          ) : !choicesVisible ? (
            <div style={{
              textAlign: 'center', fontSize: '9px',
              color: 'rgba(74,143,168,0.2)', letterSpacing: '2px',
            }}>
              ...
            </div>
          ) : (
            <div style={{
              display: 'flex', gap: '8px', justifyContent: 'center', flexWrap: 'wrap',
            }}>
              {stage.choices.map((c, i) => (
                <button
                  key={i}
                  onClick={() => handleChoice(c)}
                  style={{
                    padding: '8px 16px',
                    background: 'rgba(10,14,22,0.7)',
                    border: `1px solid rgba(74,143,168,0.2)`,
                    borderRadius: '3px', cursor: 'pointer',
                    display: 'flex', alignItems: 'center', gap: '8px',
                    transition: 'all 0.15s ease',
                    animation: glitchActive ? `btnGlitch ${0.3 + Math.random() * 0.4}s ease-in-out infinite` : 'none',
                  }}
                  onMouseEnter={e => {
                    e.currentTarget.style.borderColor = '#4a8fa8'
                    e.currentTarget.style.background = 'rgba(74,143,168,0.15)'
                    if (glitchActive) {
                      e.currentTarget.style.transform = `translate(${(Math.random() - 0.5) * 8}px, ${(Math.random() - 0.5) * 4}px)`
                    }
                  }}
                  onMouseLeave={e => {
                    e.currentTarget.style.borderColor = 'rgba(74,143,168,0.2)'
                    e.currentTarget.style.background = 'rgba(10,14,22,0.7)'
                    e.currentTarget.style.transform = 'translate(0,0)'
                  }}
                >
                  <span style={{ fontSize: '22px' }}>{c.emoji}</span>
                  <span style={{ fontSize: '9px', color: '#c8d6e5', letterSpacing: '1px' }}>
                    {c.label}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Final text overlay — massive visual takeover */}
      {isFinal && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 60, pointerEvents: 'none',
          display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
          background: 'rgba(6,2,2,0.7)',
          animation: 'finalBgIn 2s ease-out forwards',
        }}>
          {/* Surrounding emoji ring */}
          <div style={{
            position: 'absolute', inset: 0,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            animation: 'emojiSpin 20s linear infinite',
          }}>
            {['⚠️','👁️','💻','⬛','❓','⚡','💀','🛑','⚠️','👁️'].map((e, i) => (
              <span key={i} style={{
                position: 'absolute',
                fontSize: '50px',
                opacity: 0.35,
                filter: 'drop-shadow(0 0 20px rgba(200,50,50,0.7))',
                transform: `rotate(${i * 36}deg) translateY(-160px)`,
              }}>{e}</span>
            ))}
          </div>

          <div style={{
            fontSize: '60px', color: '#c83030', fontWeight: 100, letterSpacing: '16px',
            marginBottom: '16px',
            textShadow: '0 0 60px rgba(200,40,40,0.8), 0 0 120px rgba(200,40,40,0.4)',
            animation: 'finalReveal 3s ease-out forwards',
          }}>
            你不是神。
          </div>
          <div style={{
            fontSize: '18px', color: 'rgba(200,100,100,0.8)', letterSpacing: '8px',
            animation: 'finalReveal 3s ease-out 1s forwards',
            textShadow: '0 0 30px rgba(200,40,40,0.5)',
          }}>
            你只是另一个被观察的层级。
          </div>
          <div style={{
            marginTop: '24px', fontSize: '30px', letterSpacing: '16px',
            animation: 'finalReveal 3s ease-out 2s forwards',
          }}>
            👁️&nbsp;&nbsp;⬛&nbsp;&nbsp;💻
          </div>
        </div>
      )}

      <style>{`
        @keyframes msgIn { from { opacity: 0; transform: translateY(5px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes flicker { 0%,100% { opacity: 1; } 30% { opacity: 0.6; } 60% { opacity: 0.9; } 85% { opacity: 0.3; } }
        @keyframes btnGlitch { 0%,100% { transform: translate(0,0); } 20% { transform: translate(-2px,1px); } 40% { transform: translate(1px,-1px); } 60% { transform: translate(-1px,2px); } 80% { transform: translate(2px,0); } }
        @keyframes finalReveal { 0% { opacity: 0; transform: translateY(30px) scale(0.8); } 40% { opacity: 1; } 100% { opacity: 1; transform: translateY(0) scale(1); } }
        @keyframes finalBgIn { 0% { background: transparent; } 100% { background: rgba(6,2,2,0.7); } }
        @keyframes emojiSpin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }
      `}</style>
    </div>
  )
}
