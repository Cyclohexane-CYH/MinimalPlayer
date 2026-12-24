import { contextBridge, ipcRenderer } from 'electron'

const toMediaUrl = (p: string) => 'media://local/?path=' + encodeURIComponent(p)

const api = {
  library: {
    pickAndScan: () => ipcRenderer.invoke('library:pickAndScan'),
    query: (q: string) => ipcRenderer.invoke('library:query', q),
  },
  playlist: {
    list: () => ipcRenderer.invoke('playlist:list'),
    create: (name: string) => ipcRenderer.invoke('playlist:create', name),
    remove: (id: number) => ipcRenderer.invoke('playlist:remove', id),
    tracks: (id: number) => ipcRenderer.invoke('playlist:tracks', id),
    addTracks: (id: number, trackIds: number[]) => ipcRenderer.invoke('playlist:addTracks', id, trackIds),
    removeTrack: (id: number, trackId: number) => ipcRenderer.invoke('playlist:removeTrack', id, trackId),
    reorder: (id: number, orderedIds: number[]) => ipcRenderer.invoke('playlist:reorder', id, orderedIds),
    exportM3u: (id: number) => ipcRenderer.invoke('playlist:exportM3u', id),
    importM3u: () => ipcRenderer.invoke('playlist:importM3u'),
  },
  lyrics: {
    get: (trackId: number) => ipcRenderer.invoke('lyrics:get', trackId),
    setTrack: (trackId: number) => ipcRenderer.send('lyrics:track', trackId),
    pushTime: (ms: number) => ipcRenderer.send('lyrics:time', ms),
    pushDuration: (ms: number) => ipcRenderer.send('lyrics:duration', ms),
    onTrack: (cb: (id: number) => void) => {
      ipcRenderer.removeAllListeners('lyrics:track')
      ipcRenderer.on('lyrics:track', (_e, id) => cb(id))
    },
    onTime: (cb: (ms: number) => void) => {
      ipcRenderer.removeAllListeners('lyrics:time')
      ipcRenderer.on('lyrics:time', (_e, ms) => cb(ms))
    },
    onDuration: (cb: (ms: number) => void) => {
      ipcRenderer.removeAllListeners('lyrics:duration')
      ipcRenderer.on('lyrics:duration', (_e, ms) => cb(ms))
    },
    onWindowReady: (cb: () => void) => {
      ipcRenderer.removeAllListeners('lyrics:window-ready')
      ipcRenderer.on('lyrics:window-ready', () => cb())
    },
  },
  lyricsConfig: {
    get: () => ipcRenderer.invoke('lyrics:getConfig'),
    set: (patch: any) => ipcRenderer.invoke('lyrics:setConfig', patch),
    onConfig: (cb: (cfg: any) => void) => {
      ipcRenderer.removeAllListeners('lyrics:config')
      ipcRenderer.on('lyrics:config', (_e, cfg) => cb(cfg))
    },
  },
  desktopLyrics: {
    toggle: (show?: boolean) => ipcRenderer.invoke('window:toggleLyrics', show),
    setLocked: (locked: boolean) => ipcRenderer.invoke('window:setLyricsLocked', locked),
    isOpen: () => ipcRenderer.invoke('window:isLyricsOpen'),
    onState: (cb: (open: boolean) => void) => {
      ipcRenderer.removeAllListeners('desktopLyrics:state')
      ipcRenderer.on('desktopLyrics:state', (_e, open) => cb(open))
    },
  },
  toMediaUrl,
}

contextBridge.exposeInMainWorld('api', api)
contextBridge.exposeInMainWorld('electron', {
  process: { versions: process.versions },
})