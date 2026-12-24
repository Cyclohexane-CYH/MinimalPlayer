import { useEffect, useState, useCallback } from 'react'
import { FolderPlus, Search } from 'lucide-react'
import type { Playlist, Track } from '../types'
import { usePlayer } from '../store/player'

function fmt(ms: number | null) {
  if (!ms) return '--:--'
  const s = Math.round(ms / 1000)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

export default function LibraryView({ playlists, onChanged }: {
  playlists: Playlist[]
  onChanged: () => void
}) {
  const [tracks, setTracks] = useState<Track[]>([])
  const [q, setQ] = useState('')
  const [scanning, setScanning] = useState(false)

  const playAt = usePlayer(s => s.playAt)
  const currentId = usePlayer(s => s.queue[s.index]?.id)

  const load = useCallback(async (query: string) => {
    setTracks(await window.api.library.query(query))
  }, [])

  useEffect(() => {
    const t = setTimeout(() => load(q), 250)
    return () => clearTimeout(t)
  }, [q, load])

  async function scan() {
    setScanning(true)
    const r = await window.api.library.pickAndScan()
    setScanning(false)
    if (r) { await load(q); onChanged() }
  }

  async function addTo(pid: number, tid: number) {
    await window.api.playlist.addTracks(pid, [tid])
    onChanged()
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 }}>
      {/* 固定顶部 */}
      <div style={{
        padding: '16px 16px 12px',
        display: 'flex', gap: 10, alignItems: 'center',
        borderBottom: '1px solid var(--border)',
        background: 'transparent',
        flexShrink: 0,
      }}>
        <button className="btn primary" onClick={scan} disabled={scanning}>
          <FolderPlus size={15} />
          {scanning ? '扫描中…' : '扫描目录'}
        </button>

        <div style={{ position: 'relative', flex: 1 }}>
          <Search size={15} style={{
            position: 'absolute', left: 10, top: '50%',
            transform: 'translateY(-50%)',
            color: 'var(--text-faint)', pointerEvents: 'none',
          }} />
          <input className="input" value={q} onChange={e => setQ(e.target.value)}
            placeholder="搜索标题 / 艺术家 / 专辑"
            style={{ width: '100%', paddingLeft: 32 }} />
        </div>

        <span style={{ color: 'var(--text-faint)', fontSize: 12, whiteSpace: 'nowrap' }}>
          {tracks.length} 首
        </span>
      </div>

      {/* 滚动区域 */}
      <div style={{ flex: 1, overflow: 'auto', padding: '8px 16px 16px', minHeight: 0 }}>
        {tracks.length === 0 ? (
          <div style={{ textAlign: 'center', color: 'var(--text-faint)', padding: '60px 0', fontSize: 13 }}>
            曲库为空，点击「扫描目录」添加音乐
          </div>
        ) : (
          <table className="track-table">
            <thead>
              <tr>
                <th className="idx">#</th>
                <th>标题</th>
                <th>艺术家</th>
                <th>专辑</th>
                <th>时长</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {tracks.map((t, i) => (
                <tr key={t.id}
                  className={currentId === t.id ? 'playing' : ''}
                  onDoubleClick={() => playAt(tracks, i)}>
                  <td className="idx">{i + 1}</td>
                  <td className="title">{t.title}</td>
                  <td>{t.artist || '—'}</td>
                  <td>{t.album || '—'}</td>
                  <td>{fmt(t.duration_ms)}</td>
                  <td>
                    <select onChange={e => {
                      if (e.target.value) {
                        addTo(Number(e.target.value), t.id)
                        e.target.value = ''
                      }
                    }}>
                      <option value="">加入歌单…</option>
                      {playlists.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                    </select>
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