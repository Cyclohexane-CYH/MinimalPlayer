import Database from 'better-sqlite3'
import { app } from 'electron'
import { join } from 'path'
import { mkdirSync } from 'fs'

let _db: Database.Database | null = null

function createDb(): Database.Database {
  const userData = app.getPath('userData')
  mkdirSync(join(userData, 'data'), { recursive: true })

  const instance = new Database(join(userData, 'data', 'library.db'))
  instance.pragma('journal_mode = WAL')
  instance.pragma('foreign_keys = ON')

  instance.exec(`
    CREATE TABLE IF NOT EXISTS tracks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      path TEXT UNIQUE NOT NULL,
      filename TEXT NOT NULL,
      title TEXT, artist TEXT, album TEXT,
      duration_ms INTEGER, bitrate INTEGER,
      cover_path TEXT,
      file_size INTEGER, mtime INTEGER,
      added_at INTEGER,
      play_count INTEGER DEFAULT 0,
      rating INTEGER DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS idx_tracks_artist ON tracks(artist);
    CREATE INDEX IF NOT EXISTS idx_tracks_album  ON tracks(album);
    CREATE INDEX IF NOT EXISTS idx_tracks_mtime  ON tracks(mtime);

    CREATE TABLE IF NOT EXISTS playlists (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      kind TEXT NOT NULL DEFAULT 'manual',
      rules_json TEXT,
      created_at INTEGER, updated_at INTEGER
    );

    CREATE TABLE IF NOT EXISTS playlist_items (
      playlist_id INTEGER NOT NULL,
      track_id    INTEGER NOT NULL,
      position    INTEGER NOT NULL,
      added_at    INTEGER,
      PRIMARY KEY (playlist_id, track_id),
      FOREIGN KEY (playlist_id) REFERENCES playlists(id) ON DELETE CASCADE,
      FOREIGN KEY (track_id)    REFERENCES tracks(id)    ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_items_pos ON playlist_items(playlist_id, position);

    CREATE TABLE IF NOT EXISTS lyrics_cache (
      track_id   INTEGER PRIMARY KEY,
      source     TEXT,
      lrc        TEXT,
      fetched_at INTEGER,
      FOREIGN KEY (track_id) REFERENCES tracks(id) ON DELETE CASCADE
    );
  `)

  return instance
}

export function getDb(): Database.Database {
  if (!_db) _db = createDb()
  return _db
}

/**
 * 兼容原有 `import { db } from './db'` 的用法。
 * 首次真正访问 db 上的属性/方法时才创建数据库连接。
 */
export const db = new Proxy({} as Database.Database, {
  get(_target, prop) {
    const real = getDb()
    const value = Reflect.get(real, prop, real)
    return typeof value === 'function' ? value.bind(real) : value
  },
  set(_target, prop, value) {
    const real = getDb()
    return Reflect.set(real, prop, value, real)
  },
})