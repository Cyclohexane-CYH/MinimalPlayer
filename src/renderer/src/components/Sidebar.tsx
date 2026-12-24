import {
  useState, useRef, useEffect,
  type CSSProperties, type MouseEvent, type KeyboardEvent,
} from 'react'
import { Plus, Trash2, Music2, ListMusic, Upload } from 'lucide-react'
import type { Playlist, View } from '../types'

const rowStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 8,
  padding: '7px 10px',
  borderRadius: 8,
  cursor: 'pointer',
  fontSize: 13,
  color: 'var(--text-dim)',
  transition: 'background .12s, color .12s',
}

export default function Sidebar({
  playlists,
  active,
  onSelect,
  onChanged,
}: {
  playlists: Playlist[]
  active: View
  onSelect: (v: View) => void
  onChanged: () => void
}) {
  const [creating, setCreating] = useState(false)
  const [name, setName] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (creating) inputRef.current?.focus()
  }, [creating])

  async function confirmCreate() {
    const v = name.trim()
    if (!v) {
      setCreating(false)
      setName('')
      return
    }
    await window.api.playlist.create(v)
    setCreating(false)
    setName('')
    onChanged()
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') {
      e.preventDefault()
      confirmCreate()
    } else if (e.key === 'Escape') {
      setCreating(false)
      setName('')
    }
  }

  async function removePlaylist(id: number, e: MouseEvent) {
    e.stopPropagation()
    if (!confirm('删除该歌单？')) return
    await window.api.playlist.remove(id)
    onChanged()
  }

  async function importM3u() {
    const res = await window.api.playlist.importM3u()
    if (res) {
      alert(`导入 ${res.imported} 首`)
      onChanged()
    }
  }

  return (
    <aside style={{
      width: 210,
      borderRight: '1px solid var(--border)',
      background: 'var(--bg-elev)',
      padding: '14px 10px',
      display: 'flex',
      flexDirection: 'column',
      gap: 4,
      overflow: 'auto',
    }}>
      <div
        onClick={() => onSelect({ kind: 'library' })}
        style={{
          ...rowStyle,
          background: active.kind === 'library' ? 'var(--bg-active)' : 'transparent',
          color: active.kind === 'library' ? 'var(--text)' : 'var(--text-dim)',
        }}
      >
        <Music2 size={16} />
        <span>曲库</span>
      </div>

      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        fontSize: 11,
        letterSpacing: '0.06em',
        textTransform: 'uppercase',
        color: 'var(--text-faint)',
        margin: '14px 0 6px',
        padding: '0 4px',
      }}>
        <span>歌单</span>
        <button
          onClick={() => setCreating(true)}
          title="新建歌单"
          style={{
            background: 'transparent', border: 'none', color: 'var(--text-dim)',
            cursor: 'pointer', padding: 2, display: 'flex', alignItems: 'center',
          }}
        >
          <Plus size={14} />
        </button>
      </div>

      {creating && (
        <input
          ref={inputRef}
          className="input"
          value={name}
          onChange={e => setName(e.target.value)}
          onKeyDown={onKeyDown}
          onBlur={() => { setCreating(false); setName('') }}
          placeholder="歌单名称，回车创建"
          style={{ padding: '6px 8px', fontSize: 12, marginBottom: 4 }}
        />
      )}

      {playlists.map(p => {
        const on = active.kind === 'playlist' && active.id === p.id
        return (
          <div
            key={p.id}
            onClick={() => onSelect({ kind: 'playlist', id: p.id, name: p.name })}
            style={{
              ...rowStyle,
              background: on ? 'var(--bg-active)' : 'transparent',
              color: on ? 'var(--text)' : 'var(--text-dim)',
            }}
            onMouseEnter={e => {
              const del = e.currentTarget.querySelector<HTMLElement>('.del')
              if (del) del.style.opacity = '1'
            }}
            onMouseLeave={e => {
              const del = e.currentTarget.querySelector<HTMLElement>('.del')
              if (del) del.style.opacity = '0'
            }}
          >
            <ListMusic size={15} style={{ flexShrink: 0, color: 'var(--text-faint)' }} />
            <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {p.name}
            </span>
            <span
              className="del"
              onClick={e => removePlaylist(p.id, e)}
              title="删除歌单"
              style={{
                display: 'flex', alignItems: 'center',
                color: 'var(--text-faint)', opacity: 0, transition: 'opacity .12s',
              }}
            >
              <Trash2 size={13} />
            </span>
          </div>
        )
      })}

      <div style={{ flex: 1 }} />

      <button
        className="btn"
        onClick={importM3u}
        style={{ justifyContent: 'flex-start', width: '100%' }}
      >
        <Upload size={15} />
        导入 M3U
      </button>
    </aside>
  )
}