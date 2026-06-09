import { useState, useRef, useEffect } from 'react'
import { decomposeBehavior } from '../api/deepseek'
import behaviorDB from '../data/behaviorDB.json'
import VideoBackground from '../components/VideoBackground'
import { playClickSound } from '../utils/sound'

/* ─────────────────────────────────────────────
   Types
   ───────────────────────────────────────────── */
interface EmojiEntry {
  emoji: string; hexcode: string; meaning: string[]
  emotion: string[]; behavior: string[]
  urban_layer: string; day_phase: string
}
interface Message {
  id: number
  sender: 'user' | 'ai'
  emojis: string[]
  text: string
  time: string
}
interface Props {
  onAnalysisComplete: (data: {
    keywords: string[]; emotions: { loneliness: number; fatigue: number; social_connection: number; screen_exposure: number }
    behaviors: string[]; matchedEmojis: string[]
  }) => void
}

/* ─────────────────────────────────────────────
   Constants
   ───────────────────────────────────────────── */
const entries = behaviorDB as EmojiEntry[]

const categories = [
  { key: 'labor', label: 'LABOR', icon: '💻', color: '#b8865a' },
  { key: 'transport', label: 'TRANSIT', icon: '🚇', color: '#5a9fb8' },
  { key: 'consumption', label: 'CONSUME', icon: '🛒', color: '#8ab85a' },
  { key: 'social', label: 'SOCIAL', icon: '💬', color: '#b85a9f' },
  { key: 'loneliness', label: 'SOLITUDE', icon: '🌙', color: '#5a6fb8' },
  { key: 'emotion', label: 'EMOTION', icon: '😶', color: '#b85a5a' },
] as const

/* ─────────────────────────────────────────────
   AI Response Engine — local, from DNA database
   ───────────────────────────────────────────── */
interface AIResponse {
  labelCN: string
  readingEN: string
}

/* ─────────────────────────────────────────────
   AI Response Engine — based on actual emoji data
   ───────────────────────────────────────────── */

const layerNames: Record<string, string> = {
  transport: '城市交通层', labor: '劳动生产层', consumption: '消费获取层',
  social: '社交连接层', loneliness: '孤独内省层', emotion: '情绪表达层',
}

const behaviorNames: Record<string, string> = {
  late_work: '夜间加班', night_scroll: '深夜刷屏', insomnia: '失眠',
  solitude: '独处', caffeine_dependency: '咖啡因依赖', morning_routine: '晨间例行',
  commute: '通勤', urban_mobility: '城市移动', screen_time: '屏幕暴露',
  work_confinement: '工作束缚', social_media: '社交媒体', digital_attachment: '数字依赖',
  burnout: '倦怠崩溃', rest: '休眠恢复', food_delivery: '外卖获取',
  consumer_behavior: '消费行为', social_exhaustion: '社交耗竭', stress_relief: '压力释放',
  emotional_breakdown: '情绪崩溃', validation_seeking: '寻求认可', time_pressure: '时间压迫',
  performance_pressure: '绩效压力', health_anxiety: '健康焦虑', self_care: '自我维护',
  body_discipline: '身体规训', escape: '逃离现实', lying_flat: '躺平',
  social_drinking: '社交饮酒', social_mask: '社交面具', social_obligation: '社交义务',
  information_overload: '信息过载', sleep_deprivation: '睡眠剥夺', financial_stress: '财务压力',
  hurry: '匆忙赶路', anger: '愤怒', anxiety: '焦虑', sick: '生病',
  home_isolation: '居家隔离', urban_isolation: '城市孤独', connectivity_anxiety: '断网焦虑',
  battery_anxiety: '电量焦虑', notification_loop: '通知循环', pet_companion: '宠物陪伴',
  retail_therapy: '购物疗法', convenience_seeking: '追求便利', digital_detox: '数字戒断',
  outdoor: '户外活动', celebration: '庆祝', business_travel: '商务出行',
}

function generateAIResponse(emojiSeq: EmojiEntry[]): AIResponse {
  if (emojiSeq.length === 0) {
    return { labelCN: '空信号', readingEN: '未检测到有效信号。请从基因池中选择符号进行传输。' }
  }

  // ── Per-emoji analysis ──
  const lines: string[] = []
  const allLayers = new Set<string>()
  const allEmotions: string[] = []

  emojiSeq.forEach((entry, i) => {
    const meaning = entry.meaning[0]
    const layer = layerNames[entry.urban_layer] || entry.urban_layer
    const beh = entry.behavior
      .filter(b => behaviorNames[b])
      .map(b => behaviorNames[b])
      .slice(0, 2)
    const emo = entry.emotion.slice(0, 2)
    allLayers.add(entry.urban_layer)
    allEmotions.push(...emo)

    let desc = `${entry.emoji}【${meaning}】`
    if (beh.length > 0) desc += ` → 行为标签：${beh.join('、')}`
    if (emo.length > 0) desc += `；情绪标记：${emo.join('、')}`
    desc += `（来源层级：${layer}）`
    lines.push(desc)
  })

  // ── Pattern summary ──
  const layerSummary = Array.from(allLayers).map(l => layerNames[l] || l).join(' + ')
  const emotionSummary = [...new Set(allEmotions)].join('、')

  // ── Concrete findings ──
  const findings: string[] = []
  const hasStress = allEmotions.some(e => ['焦虑', '疲惫', '崩溃', '压抑', '紧张'].includes(e))
  const hasCalm = allEmotions.some(e => ['安静', '平静', '放松', '满足', '开心'].includes(e))

  if (hasStress) findings.push('⚠ 情绪负荷偏高，压力信号明显，建议启动自我维护协议')
  if (hasCalm) findings.push('✓ 情绪状态总体平稳，处于可接受的基线范围')
  if (allLayers.has('loneliness') && allLayers.has('social'))
    findings.push('⚠ 社交需求与孤独行为之间存在张力——受试者处于"连接-撤退"矛盾中')
  if (allLayers.has('labor') && allLayers.has('emotion'))
    findings.push('⚠ 劳动压力已渗透至情绪层，工作-情感边界模糊')

  if (findings.length === 0) {
    findings.push(`信号解读：该表达序列跨越 ${layerSummary} 等维度，情绪基调为${emotionSummary}。`)
  }

  // ── Assemble ──
  const detailSection = lines.join('\n')
  const findingSection = findings.join('\n')
  const fullText = `📋 信号解码结果：\n\n${detailSection}\n\n🔍 模式分析：\n${findingSection}`

  return {
    labelCN: `解析 ${emojiSeq.length} 个基因信号`,
    readingEN: fullText,
  }
}

/* ─────────────────────────────────────────────
   Sub-components
   ───────────────────────────────────────────── */

function TimeStamp() {
  const now = new Date()
  const h = String(now.getHours()).padStart(2, '0')
  const m = String(now.getMinutes()).padStart(2, '0')
  const s = String(now.getSeconds()).padStart(2, '0')
  return <span style={{ fontFamily: 'var(--font-mono)', fontSize: '8px', color: 'rgba(74,143,168,0.4)', letterSpacing: '1px' }}>{h}:{m}:{s}</span>
}

function CategoryTabs({ active, onChange }: { active: string; onChange: (k: string) => void }) {
  return (
    <div style={{ display: 'flex', gap: '1px' }}>
      {categories.map(c => (
        <button
          key={c.key}
          onClick={() => onChange(c.key)}
          style={{
            padding: '5px 10px', cursor: 'pointer',
            background: active === c.key ? `${c.color}18` : 'transparent',
            border: 'none', borderBottom: `2px solid ${active === c.key ? c.color : 'transparent'}`,
            color: active === c.key ? c.color : 'rgba(200,214,229,0.3)',
            fontSize: '8px', letterSpacing: '2px', fontFamily: 'var(--font-mono)',
            transition: 'all 0.2s ease', display: 'flex', alignItems: 'center', gap: '4px',
          }}
        >
          <span style={{ fontSize: '11px' }}>{c.icon}</span> {c.label}
        </button>
      ))}
    </div>
  )
}

/* ─────────────────────────────────────────────
   MAIN PAGE
   ───────────────────────────────────────────── */
export default function Page02_Input({ onAnalysisComplete }: Props) {
  const [messages, setMessages] = useState<Message[]>([])
  const [composer, setComposer] = useState<EmojiEntry[]>([])
  const [activeCategory, setActiveCategory] = useState('emotion')
  const [analyzing, setAnalyzing] = useState(false)
  const msgId = useRef(0)
  const chatEnd = useRef<HTMLDivElement>(null)
  const composerRef = useRef<HTMLDivElement>(null)

  // Auto-scroll chat
  useEffect(() => { chatEnd.current?.scrollIntoView({ behavior: 'smooth' }) }, [messages])

  // Filtered emoji by category
  const filtered = entries.filter(e => (e.urban_layer || 'emotion') === activeCategory)

  const addToComposer = (entry: EmojiEntry) => setComposer(prev => [...prev, entry])
  const undo = () => setComposer(prev => prev.slice(0, -1))
  const clearComposer = () => setComposer([])

  const send = () => {
    if (composer.length === 0) return
    const emojis = composer.map(e => e.emoji)
    const now = new Date()
    const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`

    // User message
    const userMsg: Message = {
      id: msgId.current++, sender: 'user', emojis,
      text: composer.map(e => e.meaning[0]).join(' · '),
      time,
    }
    setMessages(prev => [...prev, userMsg])
    const sentComposer = [...composer]
    setComposer([])

    // AI response — delay for realism
    setTimeout(() => {
      const res = generateAIResponse(sentComposer)
      const aiTime = `${String(new Date().getHours()).padStart(2, '0')}:${String(new Date().getMinutes()).padStart(2, '0')}:${String(new Date().getSeconds()).padStart(2, '0')}`
      const aiMsg: Message = {
        id: msgId.current++, sender: 'ai', emojis: [],
        text: res.readingEN,
        time: aiTime,
      }
      setMessages(prev => [...prev, aiMsg])
    }, 600 + Math.random() * 700)
  }

  const analyzeAll = async () => {
    if (analyzing) return
    setAnalyzing(true)
    const allUserMessages = messages.filter(m => m.sender === 'user')
    const allText = allUserMessages.map(m => m.text).join(', ')
    const allEmojis = allUserMessages.flatMap(m => m.emojis)

    try {
      const analysis = await decomposeBehavior(allText || 'no input')
      onAnalysisComplete({ ...analysis, matchedEmojis: [...new Set(allEmojis)] })
    } catch {
      onAnalysisComplete({
        keywords: allText.split(', '),
        emotions: { loneliness: 55, fatigue: 55, social_connection: 45, screen_exposure: 55 },
        behaviors: ['conversation_pattern'],
        matchedEmojis: [...new Set(allEmojis)],
      })
    }
    setAnalyzing(false)
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send() }
    if (e.key === 'Backspace' && composer.length > 0 && (e.target as HTMLElement).tagName !== 'INPUT') {
      e.preventDefault(); undo()
    }
  }

  return (
    <div className="page" style={{ padding: '50px 30px 16px', justifyContent: 'flex-start' }} onKeyDown={handleKeyDown} tabIndex={0}>
      <VideoBackground src="/bg-street.mp4" brightness={0.28} overlayOpacity={0.75} />

      <div style={{
        zIndex: 2, position: 'relative',
        width: '100%', maxWidth: '720px', height: 'calc(100vh - 170px)',
        display: 'flex', flexDirection: 'column',
        background: 'rgba(6,10,16,0.55)', border: '1px solid rgba(74,143,168,0.1)',
        borderRadius: '4px', overflow: 'hidden',
      }}>
        {/* ── Header ── */}
        <div style={{
          padding: '10px 18px', display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          borderBottom: '1px solid rgba(74,143,168,0.1)',
          background: 'rgba(6,10,16,0.9)',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '16px' }}>🧬</span>
            <span style={{ fontSize: '10px', letterSpacing: '4px', color: '#4a8fa8', fontFamily: 'var(--font-mono)', fontWeight: 500 }}>
              ANTHROPOCORE TERMINAL
            </span>
            <span style={{ fontSize: '7px', color: 'rgba(74,143,168,0.3)', fontFamily: 'var(--font-mono)' }}>v.3026</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <span style={{ fontSize: '8px', color: 'rgba(74,143,168,0.35)', fontFamily: 'var(--font-mono)' }}>
              {messages.filter(m => m.sender === 'user').length} SIGNALS SENT
            </span>
            <TimeStamp />
          </div>
        </div>

        {/* ── Chat area ── */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '14px 18px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {messages.length === 0 && (
            <div style={{
              flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
              opacity: 0.4, gap: '10px',
            }}>
              <div style={{ fontSize: '40px' }}>🛰️</div>
              <div style={{ fontSize: '10px', letterSpacing: '4px', color: '#4a8fa8', fontFamily: 'var(--font-mono)' }}>
                AWAITING SIGNAL INPUT
              </div>
              <div style={{ fontSize: '8px', color: 'rgba(74,143,168,0.4)', fontFamily: 'var(--font-mono)', textAlign: 'center', lineHeight: '1.8' }}>
                Select emoji genes from the pool below.<br />
                Compose a signal. Transmit to AnthropoCore.
              </div>
            </div>
          )}

          {messages.map(msg => (
            <div key={msg.id} style={{
              display: 'flex', justifyContent: msg.sender === 'user' ? 'flex-end' : 'flex-start',
              animation: 'msgIn 0.3s ease',
            }}>
              <div style={{ maxWidth: '82%' }}>
                {/* Sender label */}
                <div style={{
                  fontSize: '7px', letterSpacing: '2px',
                  color: msg.sender === 'user' ? 'rgba(200,214,229,0.3)' : '#4a8fa8',
                  fontFamily: 'var(--font-mono)', marginBottom: '3px',
                  textAlign: msg.sender === 'user' ? 'right' : 'left',
                  display: 'flex', alignItems: 'center', gap: '6px',
                  justifyContent: msg.sender === 'user' ? 'flex-end' : 'flex-start',
                }}>
                  {msg.sender === 'user' ? (
                    <>YOU · {msg.time}</>
                  ) : (
                    <>{msg.time} · ANTHROPOCORE</>
                  )}
                </div>

                {/* Emoji row (user only) */}
                {msg.sender === 'user' && msg.emojis.length > 0 && (
                  <div style={{
                    fontSize: '26px', letterSpacing: '4px', textAlign: 'right',
                    filter: 'drop-shadow(0 0 6px rgba(74,143,168,0.25))',
                    marginBottom: '4px',
                  }}>
                    {msg.emojis.join(' ')}
                  </div>
                )}

                {/* Text bubble */}
                <div style={{
                  padding: '10px 14px', borderRadius: '3px',
                  background: msg.sender === 'user'
                    ? 'rgba(74,143,168,0.1)'
                    : 'rgba(10,14,22,0.7)',
                  border: msg.sender === 'user'
                    ? '1px solid rgba(74,143,168,0.18)'
                    : '1px solid rgba(74,143,168,0.08)',
                  fontSize: '10px', lineHeight: '1.7', letterSpacing: '0.4px',
                  color: msg.sender === 'user' ? 'rgba(200,214,229,0.5)' : '#c8d6e5',
                  fontFamily: msg.sender === 'user' ? 'inherit' : 'var(--font-mono)',
                }}>
                  {msg.text}
                </div>

              </div>
            </div>
          ))}
          <div ref={chatEnd} />
        </div>

        {/* ── Composer ── */}
        <div style={{
          borderTop: '1px solid rgba(74,143,168,0.1)',
          borderBottom: '1px solid rgba(74,143,168,0.08)',
          padding: '8px 18px', minHeight: '48px',
          display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap',
          background: 'rgba(6,10,16,0.6)',
        }} ref={composerRef}>
          <span style={{ fontSize: '8px', color: 'rgba(74,143,168,0.25)', fontFamily: 'var(--font-mono)', letterSpacing: '2px', flexShrink: 0 }}>
            ▸
          </span>
          {composer.length === 0 ? (
            <span style={{ fontSize: '9px', color: 'rgba(74,143,168,0.18)', fontFamily: 'var(--font-mono)', letterSpacing: '2px' }}>
              COMPOSE SIGNAL...
            </span>
          ) : (
            composer.map((entry, i) => (
              <span key={i} style={{
                fontSize: '24px', filter: 'drop-shadow(0 0 4px rgba(74,143,168,0.3))',
                animation: 'chipIn 0.2s ease',
              }}>
                {entry.emoji}
              </span>
            ))
          )}
          {composer.length > 0 && (
            <span style={{ fontSize: '9px', color: 'rgba(74,143,168,0.6)', fontFamily: 'var(--font-mono)', animation: 'blink 1s step-end infinite' }}>|</span>
          )}
        </div>

        {/* ── Emoji palette ── */}
        <div style={{ padding: '6px 12px 8px', background: 'rgba(6,10,16,0.8)' }}>
          <CategoryTabs active={activeCategory} onChange={setActiveCategory} />
          <div style={{
            display: 'flex', flexWrap: 'wrap', gap: '3px',
            marginTop: '6px', maxHeight: '90px', overflowY: 'auto',
          }}>
            {filtered.map((entry, i) => (
              <button
                key={i}
                onClick={() => addToComposer(entry)}
                title={entry.meaning.join(' / ')}
                style={{
                  width: '38px', height: '38px', fontSize: '18px', cursor: 'pointer',
                  background: 'rgba(10,14,20,0.5)',
                  border: '1px solid rgba(74,143,168,0.08)', borderRadius: '3px',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  transition: 'all 0.12s ease',
                }}
                onMouseEnter={e => {
                  e.currentTarget.style.transform = 'scale(1.25)'
                  e.currentTarget.style.borderColor = categories.find(c => c.key === activeCategory)!.color
                  e.currentTarget.style.background = 'rgba(74,143,168,0.15)'
                  e.currentTarget.style.zIndex = '2'
                }}
                onMouseLeave={e => {
                  e.currentTarget.style.transform = 'scale(1)'
                  e.currentTarget.style.borderColor = 'rgba(74,143,168,0.08)'
                  e.currentTarget.style.background = 'rgba(10,14,20,0.5)'
                  e.currentTarget.style.zIndex = '1'
                }}
              >
                {entry.emoji}
              </button>
            ))}
          </div>
        </div>

        {/* ── Action bar ── */}
        <div style={{
          padding: '8px 14px', display: 'flex', gap: '8px',
          borderTop: '1px solid rgba(74,143,168,0.08)',
          background: 'rgba(6,10,16,0.7)',
        }}>
          <button onClick={undo} disabled={composer.length === 0} style={actBtn(composer.length === 0)}>
            ← UNDO
          </button>
          <button onClick={clearComposer} disabled={composer.length === 0} style={actBtn(composer.length === 0)}>
            CLEAR
          </button>
          <div style={{ flex: 1 }} />
          <button onClick={() => { playClickSound(); send() }} disabled={composer.length === 0} style={{
            ...actBtn(composer.length === 0),
            borderColor: composer.length > 0 ? '#4a8fa8' : 'rgba(74,143,168,0.1)',
            color: composer.length > 0 ? '#4a8fa8' : 'rgba(74,143,168,0.18)',
            fontWeight: composer.length > 0 ? 600 : 400,
          }}>
            SEND ▸
          </button>
          <button onClick={analyzeAll} disabled={messages.filter(m => m.sender === 'user').length === 0 || analyzing} style={{
            ...actBtn(messages.filter(m => m.sender === 'user').length === 0 || analyzing),
            borderColor: messages.filter(m => m.sender === 'user').length > 0 ? 'rgba(180,140,100,0.5)' : 'rgba(74,143,168,0.08)',
            color: messages.filter(m => m.sender === 'user').length > 0 ? '#b8946a' : 'rgba(74,143,168,0.15)',
          }}>
            {analyzing ? 'ANALYZING...' : 'ANALYZE ALL ▸'}
          </button>
        </div>
      </div>

      <style>{`
        @keyframes msgIn { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes chipIn { from { opacity: 0; transform: scale(0.5); } to { opacity: 1; transform: scale(1); } }
        @keyframes blink { 0%,100% { opacity: 1; } 50% { opacity: 0; } }
      `}</style>
    </div>
  )
}

function actBtn(disabled: boolean): React.CSSProperties {
  return {
    padding: '6px 14px', cursor: disabled ? 'default' : 'pointer',
    background: 'rgba(10,14,20,0.5)',
    border: '1px solid rgba(74,143,168,0.12)',
    borderRadius: '3px',
    color: disabled ? 'rgba(74,143,168,0.15)' : 'rgba(74,143,168,0.55)',
    fontSize: '9px', letterSpacing: '2px', fontFamily: 'var(--font-mono)',
    transition: 'all 0.2s ease',
  }
}
