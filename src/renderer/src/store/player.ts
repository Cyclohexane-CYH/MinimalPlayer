import { create } from 'zustand'
import type { Track } from '../types'

let audio: HTMLAudioElement | null = null
function getAudio() {
  if (!audio) {
    audio = new Audio()
    audio.preload = 'metadata'
  }
  return audio
}

export type PlayMode = 'order' | 'repeat-all' | 'repeat-one' | 'shuffle'

interface State {
  queue: Track[]
  index: number
  playing: boolean
  time: number
  duration: number
  volume: number
  mode: PlayMode
  playAt: (queue: Track[], index: number) => void
  toggle: () => void
  next: () => void
  prev: () => void
  seek: (ms: number) => void
  setVolume: (v: number) => void
  setMode: (m: PlayMode) => void
}

let lyricTimer: ReturnType<typeof setInterval> | null = null
let lastSeekAt = 0

function startLyricClock() {
  if (lyricTimer) return
  lyricTimer = setInterval(() => {
    const a = getAudio()
    if (a.paused || a.ended) return
    if (a.seeking) return
    if (Date.now() - lastSeekAt < 500) return
    window.api?.lyrics?.pushTime(a.currentTime * 1000)
  }, 100)
}

function stopLyricClock() {
  if (lyricTimer) { clearInterval(lyricTimer); lyricTimer = null }
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeunload', stopLyricClock)
}

export const usePlayer = create<State>((set, get) => {
  const a = getAudio()

  a.addEventListener('timeupdate', () => {
    if (a.seeking) return
    if (Date.now() - lastSeekAt < 500) return
    set({ time: a.currentTime * 1000 })
  })

  a.addEventListener('loadedmetadata', () => {
    if (Number.isFinite(a.duration)) {
      const ms = a.duration * 1000
      set({ duration: ms })
      window.api?.lyrics?.pushDuration(ms)
    }
  })
  a.addEventListener('play', () => set({ playing: true }))
  a.addEventListener('pause', () => set({ playing: false }))
  a.addEventListener('ended', () => {
    if (get().mode === 'repeat-one') {
      a.currentTime = 0
      a.play().catch(() => {})
    } else {
      get().next()
    }
  })
  a.addEventListener('error', () => {
    console.error('[audio] error', a.error, 'src=', a.src)
  })

  startLyricClock()

  return {
    queue: [], index: -1, playing: false, time: 0, duration: 0,
    volume: 0.8, mode: 'order',

    playAt: (queue, index) => {
      const t = queue[index]
      if (!t) return
      a.src = window.api.toMediaUrl(t.path)
      a.volume = get().volume
      window.api.lyrics.setTrack(t.id)
      window.api.lyrics.pushDuration(0)
      lastSeekAt = 0
      a.play().catch(console.error)
      set({ queue, index, time: 0, duration: 0 })
    },

    toggle: () => {
      const a2 = getAudio()
      a2.paused ? a2.play().catch(() => {}) : a2.pause()
    },

    next: () => {
      const { queue, index, mode } = get()
      if (!queue.length) return
      let ni: number
      if (mode === 'shuffle') ni = Math.floor(Math.random() * queue.length)
      else {
        ni = index + 1
        if (ni >= queue.length) {
          if (mode === 'order') { getAudio().pause(); return }
          ni = 0
        }
      }
      get().playAt(queue, ni)
    },

    prev: () => {
      const { queue, index } = get()
      if (!queue.length) return
      get().playAt(queue, index <= 0 ? queue.length - 1 : index - 1)
    },

    seek: (ms) => {
      const a2 = getAudio()
      if (a2.readyState < 1 || !Number.isFinite(a2.duration)) {
        console.warn('[seek] audio not ready, ignored. readyState=', a2.readyState)
        return
      }
      const target = Math.max(0, Math.min(ms, a2.duration * 1000))
      a2.currentTime = target / 1000
      lastSeekAt = Date.now()
      set({ time: target })
      window.api?.lyrics?.pushTime(target)
    },

    setVolume: (v) => { getAudio().volume = v; set({ volume: v }) },
    setMode: (m) => set({ mode: m }),
  }
})