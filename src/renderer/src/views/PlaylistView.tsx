import { useEffect, useState, useCallback } from 'react'
import { Download, Trash2 } from 'lucide-react'
import type { Track } from '../types'
import { usePlayer } from '../store/player'

function fmt(ms: number | null) {
  if (!ms) return '--:--'
  const s = Math.round(ms / 1000)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

export default function PlaylistView({ playlistId, name, onChanged }: {
  playlistId: number
  name: string
  onChanged: () => void
}) {
  const [tracks, setTracks] = useState<Track[]>([])
  const [dragId, setDragId] = useState<number | null>(null)

  const playAt = usePlayer(s => s.playAt)
  const currentId = usePlayer(s => s.queue[s.index]?.id)

  const load = useCallback(async () => {
    setTracks(await window.api.playlist.tracks(playlistId))
  }, [playlistId])

  useEffect(() => { load() }, [load])

  async function removeTrack(tid: number) {
    await window.api.playlist.removeTrack(playlistId, tid)
    await load()
    onChanged()
  }

  async function drop(targetId: number) {
    if (dragId == null || dragId === targetId) return
    const ids = tracks.map(t => t.id)
    const from = ids.indexOf(dragId)
    if (from < 0) return
    ids.splice(from, 1)
    const to = ids.indexOf(targetId)
    if (to < 0) return
    ids.splice(to, 0, dragId)
    await window.api.playlist.reorder(playlistId, ids)
    setDragId(null)
    await load()
  }

  async function exportM3u() {
    const p = await window.api.playlist.exportM3u(playlistId)
    if (p) alert('已导出到 ' + p)
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 }}>
      <div style={{
        padding: '16px 16px 12px',
        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        borderBottom: '1px solid var(--border)',
        flexShrink: 0,
      }}>
        <h2 style={{ margin: 0, fontSize: 18, color: 'var(--text)' }}>
          {name}
          <span style={{ color: 'var(--text-faint)', fontSize: 12, marginLeft: 8, fontWeight: 400 }}>
            {tracks.length} 首
          </span>
        </h2>
        <button className="btn" onClick={exportM3u}>
          <Download size={15} /> 导出 M3U
        </button>
      </div>

      <div style={{ flex: 1, overflow: 'auto', padding: '8px 16px 16px', minHeight: 0 }}>
        {tracks.length === 0 ? (
          <div style={{ textAlign: 'center', color: 'var(--text-faint)', padding: '60px 0', fontSize: 13 }}>
            歌单为空，从曲库添加歌曲
          </div>
        ) : (
          <table className="track-table">
            <thead>
              <tr>
                <th className="idx">#</th>
                <th>标题</th>
                <th>艺术家</th>
                <th>时长</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {tracks.map((t, i) => (
                <tr key={t.id}
                  draggable
                  onDragStart={() => setDragId(t.id)}
                  onDragOver={e => e.preventDefault()}
                  onDrop={() => drop(t.id)}
                  onDoubleClick={() => playAt(tracks, i)}
                  className={currentId === t.id ? 'playing' : ''}
                  style={{ cursor: 'grab' }}>
                  <td className="idx">{i + 1}</td>
                  <td className="title">{t.title}</td>
                  <td>{t.artist || '—'}</td>
                  <td>{fmt(t.duration_ms)}</td>
                  <td>
                    <button className="btn icon ghost" onClick={() => removeTrack(t.id)} title="移除">
                      <Trash2 size={14} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}