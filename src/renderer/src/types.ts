export interface Track {
  id: number
  path: string
  filename: string
  title: string
  artist: string | null
  album: string | null
  duration_ms: number | null
  bitrate: number | null
}

export interface Playlist {
  id: number
  name: string
  kind: string
  created_at: number
}

export type View =
  | { kind: 'library' }
  | { kind: 'playlist'; id: number; name: string }