'use strict';
/**
 * queries.js — explorer model: every catalog question, answered
 * from ozmos.db at request time. generated-only filter is a query
 * (keep iff type='generate' or origin='cover'), applied fresh on
 * every request — it cannot go stale the way the data.json build did.
 */
const { getDb } = require('./db');

const KEPT = "(type = 'generate' OR origin = 'cover')";
const SONG_COLS = `id, title, handle, visibility, status, created_at,
  song_url, cover_image_url, type, model, style, lyrics, duration,
  liked, origin, audio_file`;

function counts() {
  const db = getDb();
  const one = (sql) => db.prepare(sql).get().n;
  return {
    kept: one(`SELECT COUNT(*) n FROM suno_songs WHERE ${KEPT}`),
    public: one(`SELECT COUNT(*) n FROM suno_songs WHERE ${KEPT} AND visibility='public'`),
    audio: one(`SELECT COUNT(*) n FROM suno_songs WHERE ${KEPT} AND audio_file IS NOT NULL`),
    hours: db.prepare(
      `SELECT COALESCE(SUM(duration),0)/3600.0 h FROM suno_songs WHERE ${KEPT}`,
    ).get().h,
    driveLyrics: one('SELECT COUNT(*) n FROM drive_lyrics'),
    matchLinks: one('SELECT COUNT(*) n FROM matches'),
    matchedClips: one('SELECT COUNT(DISTINCT suno_id) n FROM matches'),
    ytMatched: one('SELECT COUNT(*) n FROM youtube_matched'),
    ytTracks: one('SELECT COUNT(DISTINCT suno_id) n FROM youtube_matched'),
    ytUnmatched: one('SELECT COUNT(*) n FROM youtube_unmatched'),
    noLyrics: one(`SELECT COUNT(*) n FROM suno_songs WHERE ${KEPT} AND (lyrics IS NULL OR lyrics='')`),
  };
}

function modelBars() {
  return getDb().prepare(
    `SELECT COALESCE(model,'no model') model, COUNT(*) n FROM suno_songs
     WHERE ${KEPT} GROUP BY model ORDER BY n DESC`,
  ).all();
}

function monthBars() {
  return getDb().prepare(
    `SELECT substr(created_at,1,7) month, COUNT(*) n FROM suno_songs
     WHERE ${KEPT} AND created_at IS NOT NULL
     GROUP BY month ORDER BY month`,
  ).all();
}

function originCounts() {
  const rows = getDb().prepare(
    `SELECT origin, COUNT(*) n FROM suno_songs WHERE ${KEPT} GROUP BY origin`,
  ).all();
  const out = { cover: 0, extension: 0, remaster: 0, upload: 0, plain: 0 };
  for (const r of rows) {
    if (r.origin && out[r.origin] !== undefined) out[r.origin] = r.n;
    else out.plain += r.n;
  }
  return out;
}

function matchBreakdown() {
  return getDb().prepare(
    'SELECT method, verdict, COUNT(*) n FROM matches GROUP BY method, verdict ORDER BY n DESC',
  ).all();
}

function topDuplicatedTitles(limit) {
  return getDb().prepare(
    `SELECT lower(title) t, COUNT(*) n FROM suno_songs WHERE ${KEPT}
     GROUP BY t ORDER BY n DESC, t LIMIT ?`,
  ).all(limit || 5);
}

/** attach match_count + matched_drive_titles + youtube rows to songs */
function decorate(songs) {
  if (!songs.length) return songs;
  const db = getDb();
  const ids = songs.map((s) => s.id);
  const marks = ids.map(() => '?').join(',');
  const matchRows = db.prepare(
    `SELECT suno_id, drive_title FROM matches WHERE suno_id IN (${marks})`,
  ).all(...ids);
  const ytRows = db.prepare(
    `SELECT * FROM youtube_matched WHERE suno_id IN (${marks})`,
  ).all(...ids);
  const byId = new Map(songs.map((s) => [s.id, s]));
  for (const s of songs) {
    s.match_count = 0;
    s.matched_drive_titles = [];
    s.youtube = [];
  }
  for (const m of matchRows) {
    const s = byId.get(m.suno_id);
    if (s) { s.match_count += 1; s.matched_drive_titles.push(m.drive_title); }
  }
  for (const v of ytRows) {
    const s = byId.get(v.suno_id);
    if (s) s.youtube.push(v);
  }
  return songs;
}

/**
 * filteredSongs({q, model, origin, vis, link, yt}) — js explorer
 * filteredSongs() parity, in sql. q searches title/style/lyrics and
 * matched youtube titles.
 */
function filteredSongs(f) {
  const where = [KEPT];
  const args = [];
  if (f.vis) { where.push('visibility = ?'); args.push(f.vis); }
  if (f.model === '__none') where.push('model IS NULL');
  else if (f.model) { where.push('model = ?'); args.push(f.model); }
  if (f.origin === '__plain') where.push('origin IS NULL');
  else if (f.origin) { where.push('origin = ?'); args.push(f.origin); }
  if (f.link === 'linked') {
    where.push('id IN (SELECT suno_id FROM matches)');
  } else if (f.link === 'unlinked') {
    where.push('id NOT IN (SELECT suno_id FROM matches)');
  } else if (f.link === 'liked') {
    where.push('liked = 1');
  }
  if (f.yt === 'yes') where.push('id IN (SELECT suno_id FROM youtube_matched)');
  else if (f.yt === 'no') where.push('id NOT IN (SELECT suno_id FROM youtube_matched)');
  if (f.q) {
    const like = `%${f.q.replace(/[%_]/g, '')}%`;
    where.push(`(lower(title) LIKE lower(?) OR lower(style) LIKE lower(?)
      OR lower(lyrics) LIKE lower(?)
      OR id IN (SELECT suno_id FROM youtube_matched
                WHERE lower(yt_title) LIKE lower(?)))`);
    args.push(like, like, like, like);
  }
  const rows = getDb().prepare(
    `SELECT ${SONG_COLS} FROM suno_songs WHERE ${where.join(' AND ')}
     ORDER BY created_at`,
  ).all(...args);
  return decorate(rows);
}

/** groupTakes(list, sort) — js explorer grouping parity. */
function groupTakes(list, sort) {
  const map = new Map();
  for (const s of list) {
    const k = String(s.title || '').toLowerCase();
    if (!map.has(k)) map.set(k, []);
    map.get(k).push(s);
  }
  const groups = [...map.entries()].map(([key, takes]) => {
    const sorted = takes.slice().sort((a, b) =>
      String(a.created_at || '').localeCompare(String(b.created_at || '')));
    const casing = {};
    let best = sorted[0].title;
    let bestN = 0;
    for (const t of sorted) {
      casing[t.title] = (casing[t.title] || 0) + 1;
      if (casing[t.title] > bestN) { bestN = casing[t.title]; best = t.title; }
    }
    const primary = sorted.filter((t) => t.liked)[0]
      || sorted[sorted.length - 1];
    return {
      key, title: best, takes: sorted, primary,
      first_at: sorted[0].created_at,
      last_at: sorted[sorted.length - 1].created_at,
    };
  });
  const maxDur = (g) => Math.max(...g.takes.map((t) => t.duration || 0));
  const by = {
    new: (a, b) => String(b.last_at).localeCompare(String(a.last_at)),
    old: (a, b) => String(a.first_at).localeCompare(String(b.first_at)),
    title: (a, b) => String(a.title).toLowerCase()
      .localeCompare(String(b.title).toLowerCase()),
    long: (a, b) => maxDur(b) - maxDur(a),
    takes: (a, b) => (b.takes.length - a.takes.length)
      || String(b.last_at).localeCompare(String(a.last_at)),
  };
  groups.sort(by[sort] || by.new);
  return groups;
}

function songById(id) {
  const row = getDb().prepare(
    `SELECT ${SONG_COLS} FROM suno_songs WHERE id = ? AND ${KEPT}`,
  ).get(id);
  if (!row) return null;
  return decorate([row])[0];
}

function siblingsOf(song) {
  const rows = getDb().prepare(
    `SELECT ${SONG_COLS} FROM suno_songs
     WHERE lower(title) = lower(?) AND ${KEPT} ORDER BY created_at`,
  ).all(song.title || '');
  return decorate(rows);
}

function matchesFor(songId) {
  return getDb().prepare(
    `SELECT m.*, d.title AS sheet_title, d.collection, d.track_number,
            d.lyric_text
     FROM matches m
     LEFT JOIN drive_lyrics d ON d.source_file_drive_id = m.drive_source_id
     WHERE m.suno_id = ?`,
  ).all(songId);
}

function allKeptLight() {
  return decorate(getDb().prepare(
    `SELECT ${SONG_COLS} FROM suno_songs WHERE ${KEPT}
     ORDER BY lower(title), created_at`,
  ).all());
}

function lyricsList(f) {
  const where = [];
  const args = [];
  if (f.collection) { where.push('collection = ?'); args.push(f.collection); }
  if (f.q) {
    const like = `%${f.q.replace(/[%_]/g, '')}%`;
    where.push('(lower(title) LIKE lower(?) OR lower(lyric_text) LIKE lower(?))');
    args.push(like, like);
  }
  if (f.match === 'matched') {
    where.push('source_file_drive_id IN (SELECT drive_source_id FROM matches)');
  } else if (f.match === 'unmatched') {
    where.push('source_file_drive_id NOT IN (SELECT drive_source_id FROM matches)');
  }
  const rows = getDb().prepare(
    `SELECT source_file_drive_id, title, track_number, collection,
            source_file_name, folder, lyric_text FROM drive_lyrics
     ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
     ORDER BY collection, track_number, lower(title)`,
  ).all(...args);
  const clipCounts = new Map(getDb().prepare(
    'SELECT drive_source_id, COUNT(*) n FROM matches GROUP BY drive_source_id',
  ).all().map((r) => [r.drive_source_id, r.n]));
  for (const r of rows) r.clip_count = clipCounts.get(r.source_file_drive_id) || 0;
  return rows;
}

function youtubeList(f) {
  const db = getDb();
  let matched = db.prepare(
    `SELECT ym.*, s.title AS song_title, s.visibility AS song_visibility
     FROM youtube_matched ym
     LEFT JOIN suno_songs s ON s.id = ym.suno_id
     ORDER BY ym.yt_title`,
  ).all().map((v) => ({ ...v, matched: true }));
  let unmatched = db.prepare(
    'SELECT yt_id, title AS yt_title, duration AS yt_duration FROM youtube_unmatched ORDER BY title',
  ).all().map((v) => ({ ...v, matched: false }));
  if (f.q) {
    const q = f.q.toLowerCase();
    const hit = (v) => String(v.yt_title || '').toLowerCase().includes(q)
      || String(v.song_title || '').toLowerCase().includes(q);
    matched = matched.filter(hit);
    unmatched = unmatched.filter(hit);
  }
  if (f.match === 'matched') return matched;
  if (f.match === 'unmatched') return unmatched;
  return [...matched, ...unmatched];
}

module.exports = {
  counts, modelBars, monthBars, originCounts, matchBreakdown,
  topDuplicatedTitles, filteredSongs, groupTakes, songById,
  siblingsOf, matchesFor, allKeptLight, lyricsList, youtubeList,
};
