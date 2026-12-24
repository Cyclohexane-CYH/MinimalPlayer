export {}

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

declare global {
  interface Window {
    electron: { process: { versions: Record<string, string> } }
    api: {
      library: {
        pickAndScan: () => Promise<{ added: number; skipped: number } | null>
        query: (q: string) => Promise<any[]>
      }
      playlist: {
        list: () => Promise<any[]>
        create: (name: string) => Promise<any>
        remove: (id: number) => Promise<void>
        tracks: (id: number) => Promise<any[]>
        addTracks: (id: number, trackIds: number[]) => Promise<void>
        removeTrack: (id: number, trackId: number) => Promise<void>
        reorder: (id: number, orderedIds: number[]) => Promise<void>
        exportM3u: (id: number) => Promise<string | null>
        importM3u: () => Promise<{ playlistId: number; imported: number } | null>
      }
      lyrics: {
        get: (trackId: number) => Promise<{ source: string; lrc: string } | null>
        setTrack: (trackId: number) => void
        pushTime: (ms: number) => void
        pushDuration: (ms: number) => void
        onTrack: (cb: (id: number) => void) => void
        onTime: (cb: (ms: number) => void) => void
        onDuration: (cb: (ms: number) => void) => void
        onWindowReady: (cb: () => void) => void
      }
      lyricsConfig: {
        get: () => Promise<LyricsConfig>
        set: (patch: Partial<LyricsConfig>) => Promise<LyricsConfig>
        onConfig: (cb: (cfg: LyricsConfig) => void) => void
      }
      desktopLyrics: {
        toggle: (show?: boolean) => Promise<boolean>
        setLocked: (locked: boolean) => Promise<void>
        isOpen: () => Promise<boolean>
        onState: (cb: (open: boolean) => void) => void
      }
      toMediaUrl: (p: string) => string
    }
  }
}