import { useEffect, useState } from 'react'
import { usePlayer } from '../store/player'
import { parseLrc, findLineIndex, type LyricLine } from '../../../shared/lrc'

export function useCurrentLyric(): string {
  const curId = usePlayer(s => s.queue[s.index]?.id)
  const [lines, setLines] = useState<LyricLine[]>([])
  const [idx, setIdx] = useState(-1)

  useEffect(() => {
    let cancelled = false
    setLines([])
    setIdx(-1)
    if (!curId) return
    window.api.lyrics.get(curId).then(res => {
      if (cancelled) return
      setLines(res ? parseLrc(res.lrc) : [])
    })
    return () => { cancelled = true }
  }, [curId])

  useEffect(() => {
    const unsub = usePlayer.subscribe((state, prev) => {
      if (state.time === prev.time) return
      setIdx(prevIdx => {
        const i = findLineIndex(lines, state.time)
        return i === prevIdx ? prevIdx : i
      })
    })
    return unsub
  }, [lines])

  return idx >= 0 && lines[idx] ? lines[idx].text : ''
}