'use strict';
/**
 * import-data.js — one-time migration into a COPY of ozmos.db:
 *   node scripts/import-data.js <db-copy> <data.json>
 * - adds suno_songs.audio_file, backfilled from data.json audio_url
 *   basenames (handler rebuilds the audio.casuconsulto.click url)
 * - creates youtube_matched + youtube_unmatched from data.json
 *   (audit vs existing youtube_links table printed, table untouched)
 * idempotent: safe to re-run on the same copy.
 */
const fs = require('fs');
const { DatabaseSync } = require('node:sqlite');

const [dbPath, dataPath] = process.argv.slice(2);
if (!dbPath || !dataPath) {
  console.error('usage: import-data.js <db-copy> <data.json>');
  process.exit(2);
}
const data = JSON.parse(fs.readFileSync(dataPath, 'utf8'));
const db = new DatabaseSync(dbPath);
db.exec('PRAGMA journal_mode=WAL;');

const cols = db.prepare('PRAGMA table_info(suno_songs)').all()
  .map((c) => c.name);
if (!cols.includes('audio_file')) {
  db.exec('ALTER TABLE suno_songs ADD COLUMN audio_file TEXT');
  console.log('added suno_songs.audio_file');
}
db.exec(`CREATE TABLE IF NOT EXISTS youtube_matched (
  yt_id TEXT, yt_title TEXT, yt_duration REAL, suno_id TEXT,
  suno_title TEXT, suno_duration REAL, dur_diff REAL, ncands INTEGER,
  PRIMARY KEY (yt_id, suno_id));
CREATE TABLE IF NOT EXISTS youtube_unmatched (
  yt_id TEXT PRIMARY KEY, title TEXT, duration REAL);`);

const updAudio = db.prepare(
  'UPDATE suno_songs SET audio_file = ? WHERE id = ?');
let audioSet = 0;
let audioMissingRow = 0;
db.exec('BEGIN');
for (const s of data.songs) {
  if (!s.audio_url) continue;
  const file = decodeURIComponent(s.audio_url.split('/').pop());
  const r = updAudio.run(file, s.id);
  if (r.changes) audioSet += 1; else audioMissingRow += 1;
}
const insYm = db.prepare(`INSERT OR REPLACE INTO youtube_matched
  (yt_id, yt_title, yt_duration, suno_id, suno_title, suno_duration,
   dur_diff, ncands) VALUES (?,?,?,?,?,?,?,?)`);
for (const v of data.youtube_matched || []) {
  insYm.run(v.yt_id, v.yt_title, v.yt_duration, v.suno_id,
    v.suno_title ?? null, v.suno_duration ?? null, v.dur_diff ?? null, v.ncands ?? null);
}
const insYu = db.prepare(
  'INSERT OR REPLACE INTO youtube_unmatched (yt_id, title, duration) VALUES (?,?,?)');
for (const v of data.youtube_unmatched || []) {
  insYu.run(v.yt_id, v.title, v.duration);
}
db.exec('COMMIT');

const one = (sql) => db.prepare(sql).get().n;
const overlap = one(`SELECT COUNT(*) n FROM youtube_links yl
  JOIN youtube_matched ym ON ym.yt_id = yl.yt_id AND ym.suno_id = yl.suno_id`);
console.log(JSON.stringify({
  audio_backfilled: audioSet,
  audio_rows_missing_in_db: audioMissingRow,
  youtube_matched: one('SELECT COUNT(*) n FROM youtube_matched'),
  youtube_unmatched: one('SELECT COUNT(*) n FROM youtube_unmatched'),
  youtube_links_existing: one('SELECT COUNT(*) n FROM youtube_links'),
  youtube_links_overlap_with_matched: overlap,
  kept: one("SELECT COUNT(*) n FROM suno_songs WHERE type='generate' OR origin='cover'"),
  kept_public: one("SELECT COUNT(*) n FROM suno_songs WHERE (type='generate' OR origin='cover') AND visibility='public'"),
  kept_audio: one("SELECT COUNT(*) n FROM suno_songs WHERE (type='generate' OR origin='cover') AND audio_file IS NOT NULL"),
}, null, 1));
