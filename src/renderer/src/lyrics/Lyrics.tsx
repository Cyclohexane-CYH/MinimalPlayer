import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { parseLrc, findLineIndex, type LyricLine } from '../../../shared/lrc'

interface LyricsConfig {
  fontSize: number
  color: string
  nextColor: string
  opacity: number
  hasBg: boolean
  bgBlur: number
  bgOpacity: number
  glow: boolean
  animation: 'fade' | 'slide' | 'bounce' | 'shake' | 'none'
  desktopLyricsOpen: boolean
  lineProgress: boolean
}

const DEFAULT_CFG: LyricsConfig = {
  fontSize: 30,
  color: '#ffffff',
  nextColor: 'rgba(255,255,255,0.55)',
  opacity: 1,
  hasBg: true,
  bgBlur: 18,
  bgOpacity: 0.55,
  glow: true,
  animation: 'fade',
  desktopLyricsOpen: false,
  lineProgress: true,
}

function clamp01(x: number) {
  return x < 0 ? 0 : x > 1 ? 1 : x
}

export default function Lyrics() {
  const [lines, setLines] = useState<LyricLine[]>([])
  const [idx, setIdx] = useState(-1)
  const [cfg, setCfg] = useState<LyricsConfig>(DEFAULT_CFG)
  const [now, setNow] = useState(0)
  const [duration, setDuration] = useState(0)
  const linesRef = useRef<LyricLine[]>([])
  const idxRef = useRef(-1)

  useEffect(() => {
    window.api.lyrics.onTrack(async (trackId) => {
      const res = await window.api.lyrics.get(trackId)
      const parsed = res ? parseLrc(res.lrc) : []
      linesRef.current = parsed
      idxRef.current = -1
      setLines(parsed)
      setIdx(-1)
    })
    window.api.lyrics.onTime((ms) => {
      setNow(ms)
      const i = findLineIndex(linesRef.current, ms)
      if (i !== idxRef.current) {
        idxRef.current = i
        setIdx(i)
      }
    })
    window.api.lyrics.onDuration(setDuration)
    window.api.lyricsConfig.get().then(setCfg)
    window.api.lyricsConfig.onConfig(setCfg)
  }, [])

  const cur = idx >= 0 ? lines[idx] : null
  const next = idx + 1 < lines.length ? lines[idx + 1] : null

  // 当前句进度：用相邻两句时间推断；无 lrc 用整首歌进度
  let curProgress = 0
  if (lines.length === 0) {
    curProgress = duration > 0 ? clamp01(now / duration) : 0
  } else if (idx >= 0) {
    const start = lines[idx].time
    const end = idx + 1 < lines.length
      ? lines[idx + 1].time
      : (duration > start ? duration : start + 8000)
    curProgress = clamp01((now - start) / Math.max(1, end - start))
  } else {
    const first = lines[0].time
    curProgress = first > 0 ? clamp01(now / first) : 0
  }

  const animClass = cfg.animation === 'none' ? '' : `ly-${cfg.animation}`

  return (
    <div style={rootStyle(cfg)}>
      <div style={cardStyle(cfg)}>
        <div style={lineBlock}>
          <div key={`cur-${idx}`} className={animClass} style={curStyle(cfg)}>
            {cur?.text ?? '♪'}
          </div>
          {cfg.lineProgress && (
            <div style={trackStyle}>
              <div style={{
                ...fillStyle,
                background: cfg.color,
                width: `${curProgress * 100}%`,
              }} />
            </div>
          )}
        </div>

        {next && (
          <div style={{ ...lineBlock, marginTop: 8 }}>
            <div style={nextStyle(cfg)}>{next.text}</div>
            {cfg.lineProgress && (
              <div style={trackStyle}>
                <div style={{
                  ...fillStyle,
                  background: cfg.color,
                  width: '0%',
                  opacity: 0.35,
                }} />
              </div>
            )}
          </div>
        )}
      </div>

      <style>{`
        .ly-fade { animation: lyFade .28s ease-out; }
        @keyframes lyFade { from { opacity: 0; } to { opacity: 1; } }

        .ly-slide { animation: lySlide .32s cubic-bezier(.22,.61,.36,1); }
        @keyframes lySlide {
          from { opacity: 0; transform: translateY(10px); }
          to   { opacity: 1; transform: translateY(0); }
        }

        .ly-bounce { animation: lyBounce .5s cubic-bezier(.34,1.56,.64,1); }
        @keyframes lyBounce {
          0%   { opacity: 0; transform: translateY(14px) scale(.92); }
          60%  { opacity: 1; transform: translateY(-3px) scale(1.03); }
          100% { opacity: 1; transform: translateY(0) scale(1); }
        }

        .ly-shake { animation: lyShake .55s ease-in-out; }
        @keyframes lyShake {
          0%, 100% { opacity: 0; transform: translateX(0); }
          15% { opacity: 1; transform: translateX(-7px); }
          30% { transform: translateX(6px); }
          45% { transform: translateX(-5px); }
          60% { transform: translateX(4px); }
          75% { transform: translateX(-3px); }
          90% { transform: translateX(2px); }
        }
      `}</style>
    </div>
  )
}

function rootStyle(cfg: LyricsConfig): CSSProperties {
  return {
    width: '100vw', height: '100vh',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    fontFamily: 'Inter, system-ui, sans-serif', textAlign: 'center',
    opacity: cfg.opacity,
    userSelect: 'none', WebkitUserSelect: 'none',
    WebkitAppRegion: 'drag',
  } as CSSProperties
}

function cardStyle(cfg: LyricsConfig): CSSProperties {
  if (!cfg.hasBg) {
    return {
      padding: '14px 28px', maxWidth: '92vw', minWidth: 320,
      display: 'flex', flexDirection: 'column', alignItems: 'center',
    }
  }
  return {
    padding: '14px 32px 16px',
    borderRadius: 18,
    background: `rgba(12, 12, 16, ${cfg.bgOpacity})`,
    backdropFilter: `blur(${cfg.bgBlur}px) saturate(1.3)`,
    WebkitBackdropFilter: `blur(${cfg.bgBlur}px) saturate(1.3)`,
    border: '1px solid rgba(255,255,255,0.10)',
    boxShadow: '0 8px 32px rgba(0,0,0,0.35)',
    maxWidth: '92vw',
    minWidth: 320,
    display: 'flex', flexDirection: 'column', alignItems: 'center',
  }
}

const lineBlock: CSSProperties = {
  display: 'inline-flex',
  flexDirection: 'column',
  alignItems: 'stretch',
  maxWidth: '100%',
}

const trackStyle: CSSProperties = {
  height: 3,
  marginTop: 5,
  borderRadius: 999,
  background: 'rgba(255,255,255,0.14)',
  overflow: 'hidden',
  width: '100%',
}

const fillStyle: CSSProperties = {
  height: '100%',
  borderRadius: 999,
  transition: 'width 0.12s linear, background-color 0.2s',
}

function curStyle(cfg: LyricsConfig): CSSProperties {
  return {
    fontSize: cfg.fontSize,
    fontWeight: 700,
    lineHeight: 1.25,
    color: cfg.color,
    textShadow: cfg.glow
      ? '0 0 18px rgba(56, 189, 248, 0.55), 0 2px 6px rgba(0, 0, 0, 0.7)'
      : '0 2px 6px rgba(0, 0, 0, 0.5)',
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  }
}

function nextStyle(cfg: LyricsConfig): CSSProperties {
  return {
    fontSize: Math.round(cfg.fontSize * 0.6),
    fontWeight: 500,
    lineHeight: 1.3,
    color: cfg.nextColor,
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    minHeight: 20,
  }
}