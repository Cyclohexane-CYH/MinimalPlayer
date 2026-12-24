import { useEffect, useState } from 'react'
import Sidebar from './components/Sidebar'
import PlayerBar from './components/PlayerBar'
import LibraryView from './views/LibraryView'
import PlaylistView from './views/PlaylistView'
import { usePlayer } from './store/player'
import type { Playlist, View } from './types'

export default function App() {
  const [playlists, setPlaylists] = useState<Playlist[]>([])
  const [view, setView] = useState<View>({ kind: 'library' })
  const [tick, setTick] = useState(0)
  const refresh = () => setTick(t => t + 1)

  useEffect(() => { window.api.playlist.list().then(setPlaylists) }, [tick])

  useEffect(() => {
    window.api.lyrics.onWindowReady(() => {
      const { queue, index, time, duration } = usePlayer.getState()
      const cur = queue[index]
      if (cur) window.api.lyrics.setTrack(cur.id)
      window.api.lyrics.pushDuration(duration)
      window.api.lyrics.pushTime(time)
    })
  }, [])

  return (
    <div style={{
      display: 'flex', flexDirection: 'column', height: '100vh',
      background: 'radial-gradient(1200px 600px at 20% -10%, #0c1d28, #0e0e11 60%)',
      color: 'var(--text)', fontFamily: 'system-ui',
    }}>
      <div style={{ flex: 1, display: 'flex', overflow: 'hidden', minHeight: 0 }}>
        <Sidebar playlists={playlists} active={view} onSelect={setView} onChanged={refresh} />
        <div style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column', minWidth: 0 }}>
          {view.kind === 'library'
            ? <LibraryView playlists={playlists} onChanged={refresh} />
            : <PlaylistView key={view.id} playlistId={view.id} name={view.name} onChanged={refresh} />}
        </div>
      </div>
      <PlayerBar />
    </div>
  )
}