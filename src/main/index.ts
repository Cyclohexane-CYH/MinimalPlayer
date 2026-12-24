import { app, protocol, Menu } from 'electron'
import { createReadStream, statSync } from 'fs'
import { Readable } from 'stream'
import { registerLibraryIpc } from './scanner'
import { registerPlaylistIpc } from './playlist'
import { registerLyricsIpc } from './lyrics'
import { createMainWindow, registerWindowIpc } from './windows'
import './db'

protocol.registerSchemesAsPrivileged([{
  scheme: 'media',
  privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, bypassCSP: true },
}])

const MIME: Record<string, string> = {
  '.mp3': 'audio/mpeg',
  '.flac': 'audio/flac',
  '.wav': 'audio/wav',
  '.m4a': 'audio/mp4',
  '.ogg': 'audio/ogg',
}

function nodeToWeb(nodeStream: Readable): ReadableStream<Uint8Array> {
  return new ReadableStream({
    start(controller) {
      nodeStream.on('data', (chunk: Buffer) => controller.enqueue(new Uint8Array(chunk)))
      nodeStream.on('end', () => controller.close())
      nodeStream.on('error', err => controller.error(err))
    },
    cancel() { nodeStream.destroy() },
  })
}

app.whenReady().then(() => {
  // 移除 File / Edit / View / Window 菜单栏
  Menu.setApplicationMenu(null)

  protocol.handle('media', async (req) => {
    const u = new URL(req.url)
    const filePath = u.searchParams.get('path')
    if (!filePath) return new Response('bad request', { status: 400 })

    let total: number
    try {
      total = statSync(filePath).size
    } catch {
      return new Response('not found', { status: 404 })
    }

    const ext = filePath.slice(filePath.lastIndexOf('.')).toLowerCase()
    const mime = MIME[ext] || 'application/octet-stream'

    const rangeHeader = req.headers.get('range')
    if (rangeHeader) {
      const m = /bytes=(\d*)-(\d*)/.exec(rangeHeader)
      if (m) {
        const start = m[1] ? parseInt(m[1], 10) : 0
        const end = m[2] ? parseInt(m[2], 10) : total - 1
        if (start > end || end >= total) {
          return new Response('range not satisfiable', {
            status: 416,
            headers: { 'Content-Range': `bytes */${total}` },
          })
        }
        const chunkSize = end - start + 1
        const stream = createReadStream(filePath, { start, end })
        return new Response(nodeToWeb(stream), {
          status: 206,
          headers: {
            'Content-Type': mime,
            'Content-Length': String(chunkSize),
            'Content-Range': `bytes ${start}-${end}/${total}`,
            'Accept-Ranges': 'bytes',
            'Cache-Control': 'no-store',
          },
        })
      }
    }

    const stream = createReadStream(filePath)
    return new Response(nodeToWeb(stream), {
      status: 200,
      headers: {
        'Content-Type': mime,
        'Content-Length': String(total),
        'Accept-Ranges': 'bytes',
        'Cache-Control': 'no-store',
      },
    })
  })

  registerLibraryIpc()
  registerPlaylistIpc()
  registerLyricsIpc()
  registerWindowIpc()
  createMainWindow()
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})