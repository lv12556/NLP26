import { useState, useRef, useEffect, useCallback } from 'react'
import Page00_Boot from './pages/Page00_Boot'
import Page01_Scan from './pages/Page01_Scan'
import Page02_Input from './pages/Page02_Input'
import Page_Observe from './pages/Page_Observe'
import Page04_Scroll from './pages/Page04_Scroll'
import Page06_Mirror from './pages/Page06_Mirror'
import Page07_Archive from './pages/Page07_Archive'
import Page_DNA from './pages/Page_DNA'
import CursorTrail from './components/CursorTrail'
import { playClickSound } from './utils/sound'
import './App.css'

interface AnalysisData {
  keywords: string[]
  emotions: { loneliness: number; fatigue: number; social_connection: number; screen_exposure: number }
  behaviors: string[]
  matchedEmojis: string[]
}
export interface PageLog { page: number; title: string; dwellTime: number; input?: string }

const pageTitles = ['BOOT', 'SCAN', 'INPUT', 'OBSERVE', 'MIRROR', 'SCROLL', 'DNA', 'ARCHIVE']

function App() {
  const [bootComplete, setBootComplete] = useState(false)
  const [currentPage, setCurrentPage] = useState(0)
  const [analysisData, setAnalysisData] = useState<AnalysisData | null>(null)
  const [behaviorLog, setBehaviorLog] = useState<PageLog[]>([])
  const pageEnterTime = useRef(Date.now())
  const audioRef = useRef<HTMLAudioElement>(null)
  const [isMuted, setIsMuted] = useState(false)
  const currentPageRef = useRef(currentPage); currentPageRef.current = currentPage

  // 背景音乐：boot 完成后挂载 audio 元素，首次用户点击时开始播放
  useEffect(() => {
    if (!bootComplete || !audioRef.current) return
    const audio = audioRef.current
    audio.volume = 0.12
    audio.loop = true
    const playOnClick = () => {
      audio.play().catch(() => {})
      document.removeEventListener('click', playOnClick)
    }
    document.addEventListener('click', playOnClick)
    return () => document.removeEventListener('click', playOnClick)
  }, [bootComplete])

  // 静音切换
  const toggleMute = useCallback(() => {
    setIsMuted(prev => {
      const next = !prev
      if (audioRef.current) {
        audioRef.current.muted = next
      }
      return next
    })
  }, [])

  const goToPage = useCallback((page: number) => {
    if (page < 0 || page > 6) return
    if (page === currentPageRef.current && bootComplete) return
    const now = Date.now()
    const dwell = Math.round((now - pageEnterTime.current) / 1000)
    const log: PageLog = { page: currentPageRef.current, title: pageTitles[currentPageRef.current + 1], dwellTime: dwell }
    if (currentPageRef.current === 1 && analysisData) log.input = analysisData.keywords.slice(0, 3).join(', ')
    setBehaviorLog(prev => {
      const last = prev[prev.length - 1]
      if (last && last.page === currentPageRef.current) { const u = [...prev]; u[u.length - 1] = log; return u }
      return [...prev, log]
    })
    pageEnterTime.current = now
    setCurrentPage(page)
  }, [bootComplete, analysisData])

  const goNext = () => goToPage(currentPageRef.current + 1)
  const goPrev = () => goToPage(currentPageRef.current - 1)
  const handleAnalysisComplete = (data: AnalysisData) => { setAnalysisData(data); goToPage(4) }
  const handleBootComplete = () => { setBootComplete(true); setCurrentPage(0); pageEnterTime.current = Date.now() }
  const handleArchiveLeave = () => { setBootComplete(false); setCurrentPage(0); setAnalysisData(null); setBehaviorLog([]); pageEnterTime.current = Date.now() }

  const renderPageContent = (pageIdx: number) => {
    const i = pageIdx
    switch (i) {
      case 0: return <Page01_Scan onNavigate={goToPage} />
      case 1: return <Page02_Input onAnalysisComplete={handleAnalysisComplete} />
      case 2: return <Page_Observe />
      case 3: return <Page06_Mirror behaviorLog={behaviorLog} currentPageVisitTime={Math.round((Date.now() - pageEnterTime.current) / 1000)} analysisData={analysisData} userInput={analysisData?.keywords?.slice(0, 3).join(', ')} onNavigate={goToPage} />
      case 4: return <Page04_Scroll />
      case 5: return <Page_DNA />
      case 6: return <Page07_Archive analysisData={analysisData} userInput={analysisData?.keywords?.slice(0, 3).join(', ')} onLeave={handleArchiveLeave} />
      default: return null
    }
  }

  if (!bootComplete) return <div className="app"><Page00_Boot onBootComplete={handleBootComplete} /></div>

  return (
    <div className="app">
      <audio ref={audioRef} loop preload="auto" style={{ display: 'none' }}><source src="/ambient.mp3" type="audio/mpeg" /></audio>
      <CursorTrail />
      <div style={{ width: '100%', height: '100%', overflow: 'hidden', position: 'relative' }}>
        <div
          key={currentPage}
          className="page-slide"
          style={{
            width: '100%', height: '100%',
          }}
        >
          {renderPageContent(currentPage)}
        </div>
      </div>

      <style>{`
        .page-slide {
          animation: slideInRight 0.35s ease backwards;
        }
        @keyframes slideInRight {
          from { opacity: 0; transform: translateX(40px); }
          to { opacity: 1; transform: translateX(0); }
        }
      `}</style>

      <nav className="top-nav">
        <div className="nav-logo" onClick={() => goToPage(0)}>CWW</div>
        <div className="nav-links">
          {pageTitles.slice(1).map((title, i) => (
            <button key={title} className={`nav-link ${currentPage === i ? 'active' : ''}`} onClick={() => goToPage(i)}>{title}</button>
          ))}
        </div>
      </nav>

      <div className="page-indicator">{String(currentPage + 1).padStart(2, '0')} / 07</div>

      {currentPage !== 6 && (
        <div className="nav">
          <button onClick={() => { playClickSound(); goPrev() }} disabled={currentPage === 0}>← PREV</button>
          <button onClick={() => { playClickSound(); goNext() }} disabled={currentPage === 6}>NEXT →</button>
        </div>
      )}

      {/* 声音控制按钮 */}
      <button
        className={`sound-toggle${isMuted ? ' muted' : ''}`}
        onClick={toggleMute}
        title={isMuted ? '取消静音' : '静音'}
        aria-label={isMuted ? '取消静音' : '静音'}
      >
        {isMuted ? '🔇' : '🔊'}
      </button>
    </div>
  )
}

export default App