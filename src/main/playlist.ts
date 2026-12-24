import { ipcMain, dialog } from 'electron'
import { readFile, writeFile } from 'fs/promises'
import { db } from './db'

export function registerPlaylistIpc() {
  ipcMain.handle('playlist:list', () =>
    db.prepare('SELECT * FROM playlists ORDER BY created_at').all())

  ipcMain.handle('playlist:create', (_e, name: string) => {
    const now = Date.now()
    const info = db.prepare('INSERT INTO playlists (name, created_at, updated_at) VALUES (?, ?, ?)').run(name, now, now)
    return db.prepare('SELECT * FROM playlists WHERE id=?').get(info.lastInsertRowid)
  })

  ipcMain.handle('playlist:remove', (_e, id: number) => {
    db.prepare('DELETE FROM playlists WHERE id=?').run(id)
  })

  ipcMain.handle('playlist:tracks', (_e, id: number) =>
    db.prepare(`SELECT t.* FROM playlist_items pi
                JOIN tracks t ON t.id = pi.track_id
                WHERE pi.playlist_id = ?
                ORDER BY pi.position`).all(id))

  ipcMain.handle('playlist:addTracks', (_e, id: number, trackIds: number[]) => {
    const row = db.prepare('SELECT COALESCE(MAX(position), -1) AS m FROM playlist_items WHERE playlist_id=?').get(id) as { m: number }
    const maxPos = row.m
    const ins = db.prepare('INSERT OR IGNORE INTO playlist_items (playlist_id, track_id, position, added_at) VALUES (?, ?, ?, ?)')
    db.transaction(() => {
      trackIds.forEach((tid, i) => ins.run(id, tid, maxPos + 1 + i, Date.now()))
    })()
  })

  ipcMain.handle('playlist:removeTrack', (_e, id: number, trackId: number) => {
    db.prepare('DELETE FROM playlist_items WHERE playlist_id=? AND track_id=?').run(id, trackId)
  })

  ipcMain.handle('playlist:reorder', (_e, id: number, orderedIds: number[]) => {
    const upd = db.prepare('UPDATE playlist_items SET position=? WHERE playlist_id=? AND track_id=?')
    db.transaction(() => {
      orderedIds.forEach((tid, i) => upd.run(i, id, tid))
    })()
  })

  ipcMain.handle('playlist:exportM3u', async (_e, id: number) => {
    const r = await dialog.showSaveDialog({
      defaultPath: 'playlist.m3u8',
      filters: [{ name: 'M3U', extensions: ['m3u8', 'm3u'] }],
    })
    if (r.canceled || !r.filePath) return null

    const rows = db.prepare(`
      SELECT t.path, t.duration_ms, t.artist, t.title
      FROM playlist_items pi JOIN tracks t ON t.id = pi.track_id
      WHERE pi.playlist_id = ? ORDER BY pi.position
    `).all(id) as any[]

    const lines = ['#EXTM3U']
    for (const t of rows) {
      lines.push(`#EXTINF:${Math.round((t.duration_ms || 0) / 1000)},${t.artist || ''} - ${t.title || ''}`)
      lines.push(t.path)
    }
    await writeFile(r.filePath, lines.join('\n'), 'utf8')
    return r.filePath
  })

  ipcMain.handle('playlist:importM3u', async () => {
    const r = await dialog.showOpenDialog({
      properties: ['openFile'],
      filters: [{ name: 'M3U', extensions: ['m3u8', 'm3u'] }],
    })
    if (r.canceled || !r.filePaths[0]) return null

    const content = await readFile(r.filePaths[0], 'utf8')
    const paths = content.split(/\r?\n/).map(l => l.trim()).filter(l => l && !l.startsWith('#'))
    const name = r.filePaths[0].split(/[\\/]/).pop()!.replace(/\.m3u8?$/i, '')
    const now = Date.now()
    const plId = db.prepare('INSERT INTO playlists (name, created_at, updated_at) VALUES (?, ?, ?)').run(name, now, now).lastInsertRowid as number
    const findTrack = db.prepare('SELECT id FROM tracks WHERE path=?')
    const insItem = db.prepare('INSERT OR IGNORE INTO playlist_items (playlist_id, track_id, position, added_at) VALUES (?, ?, ?, ?)')

    let pos = 0, imported = 0
    db.transaction(() => {
      for (const p of paths) {
        const t = findTrack.get(p) as any
        if (t) {
          insItem.run(plId, t.id, pos++, Date.now())
          imported++
        }
      }
    })()

    return { playlistId: plId, imported }
  })
}