import { ipcMain, dialog } from 'electron'
import { readdir, stat } from 'fs/promises'
import { join, extname } from 'path'
import { parseFile } from 'music-metadata'
import { db } from './db'

const AUDIO_EXTS = new Set(['.mp3', '.flac', '.wav', '.m4a', '.ogg'])

async function walk(dir: string): Promise<string[]> {
  const out: string[] = []
  const entries = await readdir(dir, { withFileTypes: true })
  for (const e of entries) {
    const full = join(dir, e.name)
    if (e.isDirectory()) out.push(...(await walk(full)))
    else if (AUDIO_EXTS.has(extname(e.name).toLowerCase())) out.push(full)
  }
  return out
}

async function mapLimit<T, R>(arr: T[], limit: number, fn: (x: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(arr.length)
  let i = 0
  const workers = Array.from({ length: Math.min(limit, arr.length) }, async () => {
    while (i < arr.length) {
      const idx = i++
      results[idx] = await fn(arr[idx])
    }
  })
  await Promise.all(workers)
  return results
}

export async function scanDirectory(dir: string): Promise<{ added: number; skipped: number }> {
  const files = await walk(dir)
  let skipped = 0

  const rows = await mapLimit(files, 8, async (file) => {
    const st = await stat(file)
    const cached = db.prepare('SELECT mtime, file_size FROM tracks WHERE path=?').get(file) as
      | { mtime: number; file_size: number }
      | undefined
    if (cached && cached.mtime === st.mtimeMs && cached.file_size === st.size) {
      skipped++
      return null
    }
    try {
      const meta = await parseFile(file)
      const c = meta.common
      return {
        path: file,
        filename: file.split(/[\\/]/).pop()!,
        title: c.title || file.replace(/\.[^.]+$/, '').split(/[\\/]/).pop()!,
        artist: c.artist || null,
        album: c.album || null,
        duration_ms: meta.format.duration ? Math.round(meta.format.duration * 1000) : null,
        bitrate: meta.format.bitrate || null,
        cover_path: null,
        file_size: st.size,
        mtime: st.mtimeMs,
        added_at: Date.now(),
      }
    } catch {
      skipped++
      return null
    }
  })

  const valid = rows.filter(Boolean) as NonNullable<(typeof rows)[number]>[]
  const upsert = db.prepare(`
    INSERT INTO tracks (path, filename, title, artist, album, duration_ms, bitrate, cover_path, file_size, mtime, added_at)
    VALUES (@path, @filename, @title, @artist, @album, @duration_ms, @bitrate, @cover_path, @file_size, @mtime, @added_at)
    ON CONFLICT(path) DO UPDATE SET
      title=excluded.title, artist=excluded.artist, album=excluded.album,
      duration_ms=excluded.duration_ms, bitrate=excluded.bitrate,
      file_size=excluded.file_size, mtime=excluded.mtime
  `)

  db.transaction((items: typeof valid) => {
    for (const r of items) upsert.run(r)
  })(valid)

  return { added: valid.length, skipped }
}

export function registerLibraryIpc() {
  ipcMain.handle('library:pickAndScan', async () => {
    const r = await dialog.showOpenDialog({ properties: ['openDirectory'] })
    if (r.canceled || !r.filePaths[0]) return null
    return scanDirectory(r.filePaths[0])
  })

  ipcMain.handle('library:query', (_e, q?: string) => {
    if (!q?.trim()) {
      return db.prepare('SELECT * FROM tracks ORDER BY added_at DESC LIMIT 2000').all()
    }
    const like = `%${q.trim()}%`
    return db.prepare(`
      SELECT * FROM tracks
      WHERE title LIKE ? OR artist LIKE ? OR album LIKE ? OR filename LIKE ?
      ORDER BY added_at DESC LIMIT 2000
    `).all(like, like, like, like)
  })
}