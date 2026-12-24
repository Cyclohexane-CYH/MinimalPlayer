import { app } from 'electron'
import { existsSync, readFileSync, writeFileSync } from 'fs'
import { join } from 'path'

export interface LyricsConfig {
  fontSize: number
  color: string
  nextColor: string
  opacity: number
  hasBg: boolean
  bgBlur: number
  bgOpacity: number
  glow: boolean
  animation: 'fade' | 'slide' | 'bounce' | 'shake' | 'none'
  desktopLyricsOpen: boolean
  lineProgress: boolean
}

const DEFAULT: LyricsConfig = {
  fontSize: 30,
  color: '#ffffff',
  nextColor: 'rgba(255,255,255,0.55)',
  opacity: 1,
  hasBg: true,
  bgBlur: 18,
  bgOpacity: 0.55,
  glow: true,
  animation: 'fade',
  desktopLyricsOpen: false,
  lineProgress: true,
}

let cfg: LyricsConfig | null = null
const file = () => join(app.getPath('userData'), 'lyrics-config.json')

export function getLyricsConfig(): LyricsConfig {
  if (cfg) return cfg
  try {
    cfg = existsSync(file())
      ? { ...DEFAULT, ...JSON.parse(readFileSync(file(), 'utf-8')) }
      : { ...DEFAULT }
  } catch {
    cfg = { ...DEFAULT }
  }
  return cfg
}

export function setLyricsConfig(patch: Partial<LyricsConfig>): LyricsConfig {
  cfg = { ...getLyricsConfig(), ...patch }
  try {
    writeFileSync(file(), JSON.stringify(cfg, null, 2))
  } catch {}
  return cfg
}