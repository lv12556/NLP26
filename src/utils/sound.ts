let ctx: AudioContext | null = null

function getCtx(): AudioContext {
  if (!ctx) ctx = new AudioContext()
  return ctx
}

/* ════════════════════════════════════════════════
   按钮点击音效
   ════════════════════════════════════════════════ */

export function playClickSound() {
  const c = getCtx()
  const now = c.currentTime

  // 瞬态层：极短白噪声 → "咔" 的质感
  const noiseLen = 0.015
  const noiseBuf = c.createBuffer(1, c.sampleRate * noiseLen, c.sampleRate)
  const data = noiseBuf.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * 0.4
  const noiseSrc = c.createBufferSource()
  noiseSrc.buffer = noiseBuf
  const noiseGain = c.createGain()
  noiseGain.gain.setValueAtTime(0.6, now)
  noiseGain.gain.exponentialRampToValueAtTime(0.001, now + noiseLen)
  noiseSrc.connect(noiseGain).connect(c.destination)
  noiseSrc.start(now)
  noiseSrc.stop(now + noiseLen)

  // 音调层：中低频短促正弦波 + 快速频率下坠 → 低沉干脆
  const osc = c.createOscillator()
  osc.type = 'sine'
  osc.frequency.setValueAtTime(800, now)
  osc.frequency.exponentialRampToValueAtTime(200, now + 0.04)
  const oscGain = c.createGain()
  oscGain.gain.setValueAtTime(0.45, now)
  oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.06)
  osc.connect(oscGain).connect(c.destination)
  osc.start(now)
  osc.stop(now + 0.06)
}

/* ════════════════════════════════════════════════
   崩坏警报音效 —— 合成脉冲警报 + 低频轰鸣
   ════════════════════════════════════════════════ */

type AlarmIntensity = 'medium' | 'high'

let alarmNodes: {
  lfo: OscillatorNode
  tone: OscillatorNode
  toneGain: GainNode
  bass: OscillatorNode
  bassGain: GainNode
  noiseSrc?: AudioBufferSourceNode
  noiseGain?: GainNode
} | null = null

function ensureCtx(): AudioContext {
  if (!ctx || ctx.state === 'closed') ctx = new AudioContext()
  if (ctx.state === 'suspended') ctx.resume()
  return ctx
}

export function startAlarm(intensity: AlarmIntensity) {
  // 如果已有警报在运行，先停掉重建（确保强度切换干净）
  stopAlarm()

  const c = ensureCtx()
  const now = c.currentTime

  // ── LFO：方波控制脉冲频率 ──
  const lfo = c.createOscillator()
  lfo.type = 'square'
  lfo.frequency.value = intensity === 'high' ? 3.5 : 1.2 // Hz

  // ── 警报音调：锯齿波 + LFO 驱动的频率振荡 ──
  const tone = c.createOscillator()
  tone.type = 'sawtooth'
  tone.frequency.value = 700

  const lfoDepth = c.createGain()
  lfoDepth.gain.value = intensity === 'high' ? 500 : 250
  lfo.connect(lfoDepth)
  lfoDepth.connect(tone.frequency)

  const toneGain = c.createGain()
  toneGain.gain.setValueAtTime(0, now)
  toneGain.gain.linearRampToValueAtTime(intensity === 'high' ? 0.09 : 0.05, now + 0.8)
  tone.connect(toneGain).connect(c.destination)

  // ── 低频轰鸣层：增加压迫感 ──
  const bass = c.createOscillator()
  bass.type = 'sawtooth'
  bass.frequency.value = intensity === 'high' ? 45 : 55

  const bassGain = c.createGain()
  bassGain.gain.setValueAtTime(0, now)
  bassGain.gain.linearRampToValueAtTime(intensity === 'high' ? 0.07 : 0.03, now + 1.2)
  bass.connect(bassGain).connect(c.destination)

  // ── 高强度下叠加噪声层（"崩坏"感）──
  let noiseSrc: AudioBufferSourceNode | undefined
  let noiseGain: GainNode | undefined
  if (intensity === 'high') {
    const noiseLen = 1
    const noiseBuf = c.createBuffer(1, c.sampleRate * noiseLen, c.sampleRate)
    const nd = noiseBuf.getChannelData(0)
    for (let i = 0; i < nd.length; i++) nd[i] = (Math.random() * 2 - 1) * 0.25
    noiseSrc = c.createBufferSource()
    noiseSrc.buffer = noiseBuf
    noiseSrc.loop = true
    noiseGain = c.createGain()
    noiseGain.gain.setValueAtTime(0, now)
    noiseGain.gain.linearRampToValueAtTime(0.025, now + 1.5)
    noiseSrc.connect(noiseGain).connect(c.destination)
    noiseSrc.start(now)
  }

  // 启动振荡器
  lfo.start(now)
  tone.start(now)
  bass.start(now)

  alarmNodes = { lfo, tone, toneGain, bass, bassGain, noiseSrc, noiseGain }
}

export function stopAlarm() {
  if (!alarmNodes) return
  const { lfo, tone, toneGain, bass, bassGain, noiseSrc, noiseGain } = alarmNodes
  const c = ctx
  const now = c ? c.currentTime : 0

  try {
    // 快速淡出避免爆音
    if (c) {
      toneGain.gain.cancelScheduledValues(now)
      toneGain.gain.setValueAtTime(toneGain.gain.value, now)
      toneGain.gain.linearRampToValueAtTime(0.001, now + 0.15)
      bassGain.gain.cancelScheduledValues(now)
      bassGain.gain.setValueAtTime(bassGain.gain.value, now)
      bassGain.gain.linearRampToValueAtTime(0.001, now + 0.15)
      if (noiseGain) {
        noiseGain.gain.cancelScheduledValues(now)
        noiseGain.gain.setValueAtTime(noiseGain.gain.value, now)
        noiseGain.gain.linearRampToValueAtTime(0.001, now + 0.15)
      }
    }
    setTimeout(() => {
      try { lfo.stop(); tone.stop(); bass.stop(); if (noiseSrc) noiseSrc.stop() } catch {}
    }, 200)
  } catch {}

  alarmNodes = null
}
