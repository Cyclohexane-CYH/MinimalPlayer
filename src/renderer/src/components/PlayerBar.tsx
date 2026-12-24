import {
  useState, useRef, useEffect,
  type CSSProperties, type PointerEvent as RPointerEvent, type ChangeEvent,
} from 'react'
import {
  Play, Pause, SkipBack, SkipForward, Volume2,
  Mic2, Lock, Unlock, Sliders,
} from 'lucide-react'
import { usePlayer } from '../store/player'
import { useCurrentLyric } from '../hooks/useCurrentLyric'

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

function fmt(ms: number) {
  const s = Math.floor(ms / 1000)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

export default function PlayerBar() {
  const queue = usePlayer(s => s.queue)
  const index = usePlayer(s => s.index)
  const playing = usePlayer(s => s.playing)
  const duration = usePlayer(s => s.duration)
  const volume = usePlayer(s => s.volume)
  const mode = usePlayer(s => s.mode)
  const toggle = usePlayer(s => s.toggle)
  const next = usePlayer(s => s.next)
  const prev = usePlayer(s => s.prev)
  const seek = usePlayer(s => s.seek)
  const setVolume = usePlayer(s => s.setVolume)
  const setMode = usePlayer(s => s.setMode)

  const cur = queue[index]

  const [lyricsOn, setLyricsOn] = useState(false)
  const [locked, setLocked] = useState(true)
  const [showSettings, setShowSettings] = useState(false)

  useEffect(() => {
    window.api.desktopLyrics.isOpen().then(setLyricsOn)
    window.api.desktopLyrics.onState(setLyricsOn)
  }, [])

  async function toggleLyrics() {
    const on = await window.api.desktopLyrics.toggle()
    setLyricsOn(on)
  }
  async function toggleLock() {
    const n = !locked
    setLocked(n)
    await window.api.desktopLyrics.setLocked(n)
  }

  return (
    <div style={{
      position: 'relative',
      borderTop: '1px solid var(--border)',
      background: 'linear-gradient(180deg, #14141a, #0e0e11)',
      padding: '12px 18px',
      display: 'grid',
      gridTemplateColumns: 'minmax(180px, 260px) 1fr minmax(180px, 260px)',
      alignItems: 'center',
      gap: 20,
    }}>
      {/* 左 */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
        <div style={{
          width: 48, height: 48, borderRadius: 10, flexShrink: 0,
          background: 'linear-gradient(135deg, #2a2a35, #1a1a22)',
          border: '1px solid var(--border)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          color: 'var(--text-faint)', fontSize: 18,
        }}>♪</div>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {cur ? cur.title : '未播放'}
          </div>
          <div style={{ fontSize: 11, color: 'var(--text-dim)', marginTop: 3, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {cur ? (cur.artist || '未知艺术家') : '选择一首歌开始播放'}
          </div>
          <NowLyric />
        </div>
      </div>

      {/* 中 */}
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button className="btn icon ghost" onClick={prev} title="上一首">
            <SkipBack size={18} fill="currentColor" strokeWidth={1.5} />
          </button>
          <button className="btn primary-round" onClick={toggle} title={playing ? '暂停' : '播放'}>
            {playing ? <Pause size={18} fill="#fff" /> : <Play size={18} fill="#fff" style={{ marginLeft: 2 }} />}
          </button>
          <button className="btn icon ghost" onClick={next} title="下一首">
            <SkipForward size={18} fill="currentColor" strokeWidth={1.5} />
          </button>
        </div>
        <ProgressBar duration={duration} seek={seek} />
      </div>

      {/* 右 */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 8 }}>
        <select value={mode} onChange={e => setMode(e.target.value as any)} title="播放模式">
          <option value="order">顺序</option>
          <option value="repeat-all">列表循环</option>
          <option value="repeat-one">单曲循环</option>
          <option value="shuffle">随机</option>
        </select>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <Volume2 size={15} style={{ color: 'var(--text-dim)' }} />
          <input
            type="range"
            className="progress"
            min={0} max={1} step={0.01}
            value={volume}
            onChange={e => setVolume(Number(e.target.value))}
            style={{ width: 64, '--p': `${volume * 100}%` } as CSSProperties}
          />
        </div>

        <button className={`btn icon ${lyricsOn ? 'active' : ''}`} onClick={toggleLyrics} title="桌面歌词">
          <Mic2 size={16} />
        </button>
        {lyricsOn && (
          <button className={`btn icon ${locked ? '' : 'active'}`} onClick={toggleLock} title={locked ? '已锁定' : '可拖动'}>
            {locked ? <Lock size={16} /> : <Unlock size={16} />}
          </button>
        )}
        <button className={`btn icon ${showSettings ? 'active' : ''}`} onClick={() => setShowSettings(v => !v)} title="歌词样式">
          <Sliders size={16} />
        </button>

        {showSettings && <LyricsSettings onClose={() => setShowSettings(false)} />}
      </div>
    </div>
  )
}

/* ---------- 进度条子组件 ---------- */
function ProgressBar({ duration, seek }: { duration: number; seek: (ms: number) => void }) {
  const seekRef = useRef<HTMLInputElement>(null)
  const draggingRef = useRef(false)
  const [dragLabel, setDragLabel] = useState<number | null>(null)
  const [displayTime, setDisplayTime] = useState(0)

  useEffect(() => {
    const unsub = usePlayer.subscribe((state, prev) => {
      if (state.time === prev.time) return
      const t = state.time
      setDisplayTime(t)
      if (draggingRef.current) return
      const el = seekRef.current
      if (!el) return
      const max = duration || 1
      const v = Math.max(0, Math.min(t, max))
      el.value = String(v)
      el.style.setProperty('--p', `${(v / max) * 100}%`)
    })
    return unsub
  }, [duration])

  useEffect(() => {
    const el = seekRef.current
    if (!el) return
    const t = usePlayer.getState().time
    const max = duration || 1
    const v = Math.max(0, Math.min(t, max))
    el.max = String(max)
    el.value = String(v)
    el.style.setProperty('--p', `${(v / max) * 100}%`)
  }, [duration])

  function onDown(e: RPointerEvent<HTMLInputElement>) {
    draggingRef.current = true
    try { e.currentTarget.setPointerCapture(e.pointerId) } catch {}
    setDragLabel(Number(e.currentTarget.value))
  }
  function onChange(e: ChangeEvent<HTMLInputElement>) {
    const v = Number(e.target.value)
    e.currentTarget.style.setProperty('--p', `${(v / (duration || 1)) * 100}%`)
    if (draggingRef.current) setDragLabel(v)
    else { seek(v); setDisplayTime(v) }
  }
  function onUp(e: RPointerEvent<HTMLInputElement>) {
    if (!draggingRef.current) return
    draggingRef.current = false
    const v = Number(e.currentTarget.value)
    setDragLabel(null)
    seek(v)
    setDisplayTime(v)
  }

  const shown = dragLabel ?? displayTime
  const pct = duration ? Math.min(100, (shown / duration) * 100) : 0

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%', maxWidth: 560 }}>
      <span style={timeStyle}>{fmt(shown)}</span>
      <input
        ref={seekRef}
        type="range"
        className="progress"
        min={0}
        max={duration || 1}
        defaultValue={0}
        onPointerDown={onDown}
        onChange={onChange}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        style={{ flex: 1, '--p': `${pct}%` } as CSSProperties}
      />
      <span style={timeStyle}>{fmt(duration)}</span>
    </div>
  )
}

const timeStyle: CSSProperties = {
  fontSize: 11, color: 'var(--text-faint)', width: 36,
  fontVariantNumeric: 'tabular-nums', textAlign: 'center',
}

/* ---------- 当前歌词子组件 ---------- */
function NowLyric() {
  const lyric = useCurrentLyric()
  if (!lyric) return null
  return (
    <div style={{
      fontSize: 11, color: 'var(--accent-2)', marginTop: 2,
      overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
    }}>
      {lyric}
    </div>
  )
}

/* ---------- 歌词设置面板 ---------- */
function LyricsSettings({ onClose }: { onClose: () => void }) {
  const [cfg, setCfg] = useState<LyricsConfig | null>(null)

  useEffect(() => { window.api.lyricsConfig.get().then(setCfg) }, [])

  const patch = async (p: Partial<LyricsConfig>) => {
    const next = await window.api.lyricsConfig.set(p)
    setCfg(next)
  }

  if (!cfg) return null

  return (
    <div className="panel">
      <div className="panel-title">桌面歌词样式</div>

      <label className="row">
        <span>字号</span>
        <input type="range" min={18} max={48} step={1} value={cfg.fontSize}
          onChange={e => patch({ fontSize: Number(e.target.value) })} />
        <span className="val">{cfg.fontSize}</span>
      </label>

      <label className="row">
        <span>文字颜色</span>
        <input type="color" value={cfg.color}
          onChange={e => patch({ color: e.target.value })} />
        <span style={{ marginLeft: 8 }}>下一行</span>
        <input type="color" value="#9b9ba8"
          onChange={e => patch({ nextColor: e.target.value })} />
      </label>

      <label className="row">
        <span>整体不透明度</span>
        <input type="range" min={0.3} max={1} step={0.05} value={cfg.opacity}
          onChange={e => patch({ opacity: Number(e.target.value) })} />
        <span className="val">{Math.round(cfg.opacity * 100)}%</span>
      </label>

      <label className="row">
        <input type="checkbox" checked={cfg.hasBg}
          onChange={e => patch({ hasBg: e.target.checked })} />
        <span>显示背景卡片</span>
      </label>

      {cfg.hasBg && (
        <>
          <label className="row">
            <span>背景不透明度</span>
            <input type="range" min={0} max={0.9} step={0.05} value={cfg.bgOpacity}
              onChange={e => patch({ bgOpacity: Number(e.target.value) })} />
            <span className="val">{Math.round(cfg.bgOpacity * 100)}%</span>
          </label>
          <label className="row">
            <span>背景模糊</span>
            <input type="range" min={0} max={32} step={1} value={cfg.bgBlur}
              onChange={e => patch({ bgBlur: Number(e.target.value) })} />
            <span className="val">{cfg.bgBlur}</span>
          </label>
        </>
      )}

      <label className="row">
        <input type="checkbox" checked={cfg.glow}
          onChange={e => patch({ glow: e.target.checked })} />
        <span>文字发光</span>
      </label>

      <label className="row">
        <input type="checkbox" checked={cfg.lineProgress}
          onChange={e => patch({ lineProgress: e.target.checked })} />
        <span>歌词下方进度条</span>
      </label>

      <label className="row">
        <span>切换动画</span>
        <select value={cfg.animation}
          onChange={e => patch({ animation: e.target.value as any })}>
          <option value="fade">淡入</option>
          <option value="slide">滑入</option>
          <option value="bounce">弹跳</option>
          <option value="shake">抖动</option>
          <option value="none">无</option>
        </select>
      </label>

      <div style={{ textAlign: 'right' }}>
        <button className="btn" onClick={onClose}>关闭</button>
      </div>
    </div>
  )
}