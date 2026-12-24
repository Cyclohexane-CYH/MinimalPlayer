import { BrowserWindow, ipcMain, screen } from 'electron'
import { join } from 'path'
import { getLyricsConfig, setLyricsConfig } from './config'

let mainWin: BrowserWindow | null = null
let lyricsWin: BrowserWindow | null = null
let lyricsLocked = true

const isDev = !!process.env['ELECTRON_RENDERER_URL']

export const getMainWindow = () => mainWin
export const getLyricsWindow = () => lyricsWin

function sendLyricsState(open: boolean) {
  if (mainWin && !mainWin.isDestroyed()) {
    mainWin.webContents.send('desktopLyrics:state', open)
  }
}

export function createMainWindow(): BrowserWindow {
  mainWin = new BrowserWindow({
    width: 1100, height: 720, backgroundColor: '#111',
    webPreferences: { preload: join(__dirname, '../preload/index.js'), sandbox: false },
  })

  mainWin.webContents.once('did-finish-load', () => {
    // 恢复上次的桌面歌词开关状态
    if (getLyricsConfig().desktopLyricsOpen && !lyricsWin) {
      createLyricsWindow()
    }
  })

  if (isDev) mainWin.loadURL(process.env['ELECTRON_RENDERER_URL']!)
  else mainWin.loadFile(join(__dirname, '../renderer/index.html'))

  mainWin.on('closed', () => {
    lyricsWin?.close()
    lyricsWin = null
    mainWin = null
  })
  return mainWin
}

function createLyricsWindow(): BrowserWindow {
  const { width } = screen.getPrimaryDisplay().workAreaSize
  const w = 900, h = 200
  lyricsWin = new BrowserWindow({
    width: w, height: h, x: Math.round((width - w) / 2), y: 40,
    transparent: true, frame: false, alwaysOnTop: true, skipTaskbar: true,
    resizable: false, hasShadow: false, backgroundColor: '#00000000',
    webPreferences: { preload: join(__dirname, '../preload/index.js'), sandbox: false },
  })
  lyricsWin.setAlwaysOnTop(true, 'screen-saver')
  lyricsWin.setIgnoreMouseEvents(lyricsLocked, { forward: true })

  if (isDev) lyricsWin.loadURL(process.env['ELECTRON_RENDERER_URL'] + '/lyrics.html')
  else lyricsWin.loadFile(join(__dirname, '../renderer/lyrics.html'))

  lyricsWin.webContents.on('did-finish-load', () => {
    mainWin?.webContents.send('lyrics:window-ready')
  })
  lyricsWin.on('closed', () => {
    lyricsWin = null
    sendLyricsState(false)
  })

  sendLyricsState(true)
  return lyricsWin
}

export function toggleLyricsWindow(show?: boolean): boolean {
  const shouldShow = show ?? !lyricsWin
  if (shouldShow && !lyricsWin) {
    createLyricsWindow()
    setLyricsConfig({ desktopLyricsOpen: true })
  }
  if (!shouldShow && lyricsWin) {
    lyricsWin.close()
    lyricsWin = null
    setLyricsConfig({ desktopLyricsOpen: false })
  }
  return !!lyricsWin
}

export function setLyricsLocked(locked: boolean) {
  lyricsLocked = locked
  lyricsWin?.setIgnoreMouseEvents(locked, { forward: true })
}

export function registerWindowIpc() {
  ipcMain.handle('window:toggleLyrics', (_e, show?: boolean) => toggleLyricsWindow(show))
  ipcMain.handle('window:setLyricsLocked', (_e, locked: boolean) => setLyricsLocked(locked))
  ipcMain.handle('window:isLyricsOpen', () => !!lyricsWin)
}