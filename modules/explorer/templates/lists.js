'use strict';
/** lists.js — explorer views: plain A–Z track index, drive lyrics,
 *  youtube. ported from gen-suno-static.py index + index.html tabs. */
const { esc } = require('../../../host');
const fmt = require('../lib/format');
const { chrome } = require('./shell');
const { tabs, options, n } = require('./home');

function tracksIndexBody(songs, c) {
  const ordered = songs.slice().sort((a, b) =>
    String(a.title || '').toLowerCase()
      .localeCompare(String(b.title || '').toLowerCase()));
  const groups = new Map();
  for (const s of ordered) {
    const ch = (s.title || '').slice(0, 1).toUpperCase();
    const key = /[A-Z]/.test(ch) ? ch : '#';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(s);
  }
  const letters = [...groups.keys()].sort((a, b) =>
    (a === '#') - (b === '#') || a.localeCompare(b));
  const h = ['<h1>All tracks</h1>',
    `<p class="lede">${n(songs.length)} tracks in the catalog — ${n(c.public)} published, ${n(c.audio)} with an audio copy, ${n(c.ytTracks)} on YouTube. Every row is a plain link to that track’s own page.</p>`,
    '<p class="alpha">' + letters.map((ch) =>
      `<a href="#${esc(ch.toLowerCase())}">${esc(ch)}</a>`).join(' ') + '</p>'];
  for (const ch of letters) {
    h.push(`<h2 id="${esc(ch.toLowerCase())}">${esc(ch)} — ${groups.get(ch).length}</h2><ul class="tracks">`);
    for (const s of groups.get(ch)) {
      const meta = [fmt.fmtDate(s.created_at), fmt.fmtDur(s.duration),
        s.model || 'no model',
        s.visibility === 'public' ? 'published' : 'unpublished'];
      if (s.audio_file) meta.push('▶ audio');
      if ((s.youtube || []).length) meta.push('▶ youtube');
      h.push(`<li><a href="/tracks/${esc(s.id)}">${esc(s.title || '(untitled)')}</a> <span class="meta">· ${meta.map(esc).join(' · ')}</span></li>`);
    }
    h.push('</ul>');
  }
  return chrome(h.join('\n'));
}

function lyricsBody(d) {
  const f = d.filters;
  const h = ['<h1>Drive Lyrics</h1>', tabs('lyrics', d.counts)];
  h.push('<section style="margin-top:0">'
    + '<form class="controls c3" method="get" action="/lyrics">'
    + `<div><label for="lq">Search lyric title or text</label><input id="lq" name="q" type="search" value="${esc(f.q)}" placeholder="Search inside the lyric sheets…"></div>`
    + `<div><label for="fColl">Collection</label><select id="fColl" name="collection">${options([
      ['', 'All collections'], ['ozmos', 'ozmos'], ['cito-nihil-old', 'cito-nihil old'],
    ], f.collection)}</select></div>`
    + `<div><label for="fLMatch">Match status</label><select id="fLMatch" name="match">${options([
      ['', 'All lyrics'], ['matched', 'Has clips'], ['unmatched', 'No clips yet'],
    ], f.match)}</select></div>`
    + '<div><label aria-hidden="true">&nbsp;</label><button class="tab" type="submit">Apply filters</button></div>'
    + '</form>'
    + `<div class="result-meta"><span>${n(d.rows.length)} lyric sheet${d.rows.length === 1 ? '' : 's'}</span><span>Full sheet text below each title.</span></div>`
    + '<div class="list">'
    + (d.pageRows.length ? d.pageRows.map((l) => {
      const { snippet, more } = fmt.lyricSnippet(l.lyric_text || '');
      return '<div class="group"><div class="take">'
        + `<strong>${esc(l.title)}</strong> <span class="muted">· ${esc(l.collection)}`
        + (l.track_number ? ` · track ${esc(l.track_number)}` : '')
        + ` · ${l.clip_count} clip${l.clip_count === 1 ? '' : 's'}</span>`
        + (snippet ? `<pre>${esc(snippet)}</pre>` : '')
        + (more > 0 ? `<p class="small muted">…and ${more} more line${more === 1 ? '' : 's'} in the full sheet</p>` : '')
        + `<details><summary>full lyric sheet</summary><pre>${esc(fmt.stripFences(l.lyric_text || ''))}</pre></details>`
        + '</div></div>';
    }).join('') : '<div class="empty">No lyric sheets match.</div>')
    + '</div>'
    + (d.nextPageUrl
      ? `<p><a class="loadmore" href="${esc(d.nextPageUrl)}">Show more lyrics (${n(d.remaining)} remaining)</a></p>`
      : '')
    + '</section>');
  return chrome(h.join('\n'), 'ozmos · drive lyrics');
}

function youtubeBody(d) {
  const f = d.filters;
  const h = ['<h1>YouTube</h1>', tabs('youtube', d.counts)];
  h.push('<section style="margin-top:0">'
    + '<form class="controls c2" method="get" action="/youtube">'
    + `<div><label for="yq">Search video or song title</label><input id="yq" name="q" type="search" value="${esc(f.q)}" placeholder="Search the YouTube videos…"></div>`
    + `<div><label for="fYtMatch">Match status</label><select id="fYtMatch" name="match">${options([
      ['', `All videos (${n(d.counts.ytMatched + d.counts.ytUnmatched)})`],
      ['matched', `Matched to a Suno clip (${n(d.counts.ytMatched)})`],
      ['unmatched', `No Suno match (${n(d.counts.ytUnmatched)})`],
    ], f.match)}</select></div>`
    + '<div><label aria-hidden="true">&nbsp;</label><button class="tab" type="submit">Apply filters</button></div>'
    + '</form>'
    + `<div class="result-meta"><span>${n(d.rows.length)} video${d.rows.length === 1 ? '' : 's'}</span><span>Matched ones open their Suno clip; the rest never matched a clip in this catalog.</span></div>`
    + '<div class="list">'
    + (d.pageRows.length ? d.pageRows.map((v) =>
      '<div class="group"><div class="take">'
      + `<span style="color:var(--pink)">▶</span> <a href="${esc(fmt.ytUrl(v.yt_id))}" target="_blank" rel="noopener">${esc(v.yt_title)} ↗</a> `
      + `<span class="muted">(${fmt.fmtDur(v.yt_duration)} video)</span>`
      + (v.matched && v.suno_id
        ? `<div class="take-links"><a href="/tracks/${esc(v.suno_id)}">Suno clip: ${esc(v.song_title || v.suno_title || '')} →</a></div>`
        : ' <span class="pill warn">no Suno match</span>')
      + '</div></div>').join('')
      : '<div class="empty">No videos match.</div>')
    + '</div>'
    + (d.nextPageUrl
      ? `<p><a class="loadmore" href="${esc(d.nextPageUrl)}">Show more videos (${n(d.remaining)} remaining)</a></p>`
      : '')
    + '</section>');
  return chrome(h.join('\n'), 'ozmos · youtube');
}

module.exports = { tracksIndexBody, lyricsBody, youtubeBody };
