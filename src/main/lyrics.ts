import { ipcMain, net } from 'electron'
import { existsSync } from 'fs'
import { readFile } from 'fs/promises'
import { parseFile } from 'music-metadata'
import { db } from './db'
import { getLyricsWindow } from './windows'
import { getLyricsConfig, setLyricsConfig } from './config'

function saveCache(trackId: number, source: string, lrc: string) {
  db.prepare(`INSERT INTO lyrics_cache (track_id, source, lrc, fetched_at) VALUES (?,?,?,?)
    ON CONFLICT(track_id) DO UPDATE SET source=excluded.source, lrc=excluded.lrc, fetched_at=excluded.fetched_at`)
    .run(trackId, source, lrc, Date.now())
}

async function fetchFromLrclib(title: string, artist: string, durSec?: number): Promise<string | null> {
  const headers = { 'User-Agent': 'MinimalPlayer/1.0.0 (local)' }
  try {
    const p = new URLSearchParams({ track_name: title })
    if (artist) p.set('artist_name', artist)
    if (durSec) p.set('duration', String(durSec))
    const res = await net.fetch('https://lrclib.net/api/get?' + p.toString(), { headers })
    if (res.ok) {
      const j: any = await res.json()
      if (j?.syncedLyrics?.trim()) return j.syncedLyrics
    }
  } catch {}
  try {
    const q = [artist, title].filter(Boolean).join(' ')
    const res = await net.fetch('https://lrclib.net/api/search?q=' + encodeURIComponent(q), { headers })
    if (res.ok) {
      const arr: any[] = await res.json()
      const pick = arr.find(x => x.syncedLyrics && (!durSec || Math.abs((x.duration || 0) - durSec) <= 3))
        || arr.find(x => x.syncedLyrics)
      if (pick?.syncedLyrics) return pick.syncedLyrics
    }
  } catch {}
  return null
}

export async function getLyrics(trackId: number): Promise<{ source: string; lrc: string } | null> {
  const t = db.prepare('SELECT * FROM tracks WHERE id=?').get(trackId) as any
  if (!t) return null

  const lrcPath = t.path.replace(/\.[^.\\/]+$/, '.lrc')
  if (existsSync(lrcPath)) {
    const raw = await readFile(lrcPath, 'utf8')
    if (raw.trim()) { saveCache(trackId, 'lrc', raw); return { source: 'lrc', lrc: raw } }
  }

  try {
    const meta = await parseFile(t.path)
    const embedded: any = meta.common.lyrics?.[0]
    const text = typeof embedded === 'string' ? embedded : embedded?.text
    if (text?.trim()) { saveCache(trackId, 'embedded', text); return { source: 'embedded', lrc: text } }
  } catch {}

  const hit = db.prepare('SELECT source, lrc FROM lyrics_cache WHERE track_id=?').get(trackId) as any
  if (hit?.lrc) return { source: hit.source, lrc: hit.lrc }

  const title = t.title || t.filename.replace(/\.[^.]+$/, '')
  const durSec = t.duration_ms ? Math.round(t.duration_ms / 1000) : undefined
  const online = await fetchFromLrclib(title, t.artist || '', durSec)
  if (online) { saveCache(trackId, 'online:lrclib', online); return { source: 'online:lrclib', lrc: online } }

  return null
}

export function registerLyricsIpc() {
  ipcMain.handle('lyrics:get', (_e, trackId: number) => getLyrics(trackId))
  ipcMain.on('lyrics:track', (_e, trackId: number) => {
    getLyricsWindow()?.webContents.send('lyrics:track', trackId)
  })
  ipcMain.on('lyrics:time', (_e, ms: number) => {
    getLyricsWindow()?.webContents.send('lyrics:time', ms)
  })
  ipcMain.on('lyrics:duration', (_e, ms: number) => {
    getLyricsWindow()?.webContents.send('lyrics:duration', ms)
  })

  ipcMain.handle('lyrics:getConfig', () => getLyricsConfig())
  ipcMain.handle('lyrics:setConfig', (_e, patch) => {
    const next = setLyricsConfig(patch)
    getLyricsWindow()?.webContents.send('lyrics:config', next)
    return next
  })
}