export interface LyricLine { time: number; text: string }

export function parseLrc(raw: string): LyricLine[] {
  const lines: LyricLine[] = []
  let offset = 0
  for (const line of raw.split(/\r?\n/)) {
    const off = line.match(/\[offset:\s*([+-]?\d+)\s*\]/i)
    if (off) { offset = Number(off[1]); continue }
    const matches = [...line.matchAll(/\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g)]
    if (!matches.length) continue
    const text = line.replace(/\[[^\]]*\]/g, '').trim()
    for (const m of matches) {
      const min = Number(m[1]), sec = Number(m[2])
      const ms = Number((m[3] || '0').padEnd(3, '0').slice(0, 3))
      lines.push({ time: (min * 60 + sec) * 1000 + ms + offset, text })
    }
  }
  return lines.sort((a, b) => a.time - b.time)
}

export function findLineIndex(lines: LyricLine[], ms: number): number {
  let lo = 0, hi = lines.length - 1, ans = -1
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    if (lines[mid].time <= ms) { ans = mid; lo = mid + 1 } else hi = mid - 1
  }
  return ans
}