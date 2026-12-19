'use strict';
/** format.js — explorer model: small shaping helpers.
 *  ported from gen-suno-static.py / index.html so server-rendered
 *  pages read identically to the static + js versions. */

function fmtDur(sec) {
  if (sec === null || sec === undefined) return '—';
  const s = Math.round(sec);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function fmtDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
}

const ORIGIN = {
  cover: 'Cover', remaster: 'Remaster',
  extension: 'Extension', upload: 'Upload',
};
function originLabel(o) { return ORIGIN[o] || 'Plain generation'; }

function ytUrl(id) { return `https://www.youtube.com/watch?v=${id}`; }

function audioUrl(song) {
  if (!song.audio_file) return null;
  return 'https://audio.casuconsulto.click/suno/published/'
    + encodeURIComponent(song.audio_file);
}

function stripFences(body) {
  return String(body || '').split('\n')
    .filter((ln) => !/^\s*```/.test(ln)).join('\n').replace(/^\n+|\n+$/g, '');
}

/** first 5 non-empty lines of the sheet's lyric section (js card parity) */
function lyricSnippet(lyricText) {
  const lines = stripFences(lyricText).split('\n');
  let start = 0;
  for (let i = 0; i < lines.length; i += 1) {
    const t = lines[i].trim();
    if (/^##\s+(Full Lyrical Text|Lyrics)\s*$/.test(t)
        || t === 'Full Lyrical Text' || t === 'Lyrics') {
      start = i + 1;
      break;
    }
  }
  const nonEmpty = lines.slice(start).filter((x) => x.trim() !== '');
  return { snippet: nonEmpty.slice(0, 5).join('\n'), more: nonEmpty.length - 5 };
}

function initials(title) {
  const words = String(title || '?').trim().split(/\s+/).filter(Boolean);
  return words.slice(0, 2).map((w) => w[0].toUpperCase()).join('') || '?';
}

module.exports = {
  fmtDur, fmtDate, originLabel, ytUrl, audioUrl,
  stripFences, lyricSnippet, initials,
};
