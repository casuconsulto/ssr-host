'use strict';
/** track.js — explorer view: one track page.
 *  field-for-field port of gen-suno-static.py track_page()
 *  (which mirrors index.html openSong). links extensionless. */
const { esc } = require('../../../host');
const fmt = require('../lib/format');
const { chrome } = require('./shell');

function takeLinks(sib, isSelf) {
  const links = [`<a href="${esc(sib.song_url)}" target="_blank" rel="noopener">Suno ↗</a>`];
  for (const v of sib.youtube || []) {
    links.push(`<a href="${esc(fmt.ytUrl(v.yt_id))}" target="_blank" rel="noopener" style="color:var(--pink)">▶ YouTube</a>`);
  }
  links.push(`<a href="https://cdn1.suno.ai/${esc(sib.id)}.mp3" target="_blank" rel="noopener">MP3</a>`);
  links.push(`<a href="https://cdn1.suno.ai/${esc(sib.id)}.mp4" target="_blank" rel="noopener">MP4</a>`);
  const au = fmt.audioUrl(sib);
  if (au) links.push(`<a href="${esc(au)}" target="_blank" rel="noopener">Audio ↗</a>`);
  if (!isSelf) links.push(`<a href="/tracks/${esc(sib.id)}">Details →</a>`);
  return links.join('');
}

function trackBody(s, sibs, matches) {
  const t = s.title || '(untitled)';
  const h = ['<p><a class="back" href="/tracks/">&larr; all tracks</a></p>'];
  h.push(`<h1>${esc(t)}${s.liked ? ' ♥' : ''}</h1>`);
  const vis = s.visibility === 'public'
    ? 'published'
    : 'unpublished — never posted publicly; this link is the way in';
  h.push(`<p class="small muted">${esc(fmt.fmtDate(s.created_at))} · ${fmt.fmtDur(s.duration)} · ${esc(vis)}</p>`);
  if (s.cover_image_url) {
    h.push(`<img class="cover" src="${esc(s.cover_image_url)}" alt="Cover art for ${esc(t)}">`);
  }
  h.push('<dl class="kv">'
    + `<dt>Model</dt><dd>${esc(s.model || '—')}</dd>`
    + `<dt>Origin</dt><dd>${esc(fmt.originLabel(s.origin))}</dd>`
    + `<dt>Visibility</dt><dd>${s.visibility === 'public' ? 'Published on Suno' : 'Unpublished — opens with the direct link'}</dd>`
    + `<dt>Status</dt><dd>${esc(s.status || '—')}</dd>`
    + `<dt>Clip ID</dt><dd><code>${esc(s.id)}</code></dd>`
    + `<dt>Same title</dt><dd>${sibs.length} clip${sibs.length !== 1 ? 's' : ''} share this title</dd></dl>`);
  const au = fmt.audioUrl(s);
  if (au) {
    h.push('<h3>Listen</h3>');
    h.push(`<audio controls preload="metadata" src="${esc(au)}" style="width:100%">Your browser does not support the audio element.</audio>`);
    h.push(`<p class="small muted" style="margin-top:4px">Local copy — plays here with no Suno app. <a href="${esc(au)}" download>Download the mp3 ↗</a></p>`);
  }
  if (s.origin === 'cover') {
    h.push('<p class="small muted" style="margin-top:12px">Suno tags this clip as a cover but never returns which source clip it was made from — no source clip id or reference audio id exists anywhere in the retrieved metadata.</p>');
  }
  if (s.style) h.push(`<h3>Style prompt</h3><pre>${esc(s.style)}</pre>`);
  if (s.lyrics) h.push(`<h3>Lyrics</h3><pre>${esc(s.lyrics)}</pre>`);
  if (sibs.length > 1) {
    h.push(`<h3>All takes with this title (${sibs.length})</h3>`);
    sibs.forEach((sib, i) => {
      h.push('<div class="take"><div>'
        + `<strong>Take ${i + 1}</strong>`
        + (sib.id === s.id ? ' · <em>viewing</em>' : '')
        + (sib.liked ? ' ♥ liked' : '')
        + (sib.visibility !== 'public' ? ' · unpublished' : '')
        + ` · ${esc(fmt.fmtDate(sib.created_at))} · ${esc(sib.model || 'no model')} · ${fmt.fmtDur(sib.duration)}<br>`
        + `<span class="tid">Clip ID <code>${esc(sib.id)}</code></span></div>`
        + `<div class="take-links">${takeLinks(sib, sib.id === s.id)}</div></div>`);
    });
  }
  if (matches.length) {
    h.push(`<h3>Linked Drive lyric${matches.length > 1 ? 's' : ''}</h3>`);
    for (const m of matches) {
      if (!m.sheet_title) {
        h.push(`<p class="small"><strong>${esc(m.drive_title)}</strong> <span class="muted">· matched by ${esc(m.method)} (${esc(m.verdict)})</span></p>`);
        continue;
      }
      const { snippet, more } = fmt.lyricSnippet(m.lyric_text || '');
      h.push('<div class="take"><h3 style="margin:0">From the Drive lyric sheet</h3>'
        + `<p class="small" style="margin-top:4px"><strong>${esc(m.sheet_title)}</strong> <span class="muted">· ${esc(m.collection)}`
        + (m.track_number ? ` · track ${esc(m.track_number)}` : '')
        + ` · matched by ${esc(m.method)} (${esc(m.verdict)})</span></p>`
        + (snippet ? `<pre>${esc(snippet)}</pre>` : '')
        + (more > 0
          ? `<p class="small muted" style="margin-top:6px">…and ${more} more line${more !== 1 ? 's' : ''} in the full sheet (see the <a href="/lyrics">Drive Lyrics view</a>)</p>`
          : '')
        + '</div>');
    }
  }
  const yts = s.youtube || [];
  if (yts.length) {
    h.push('<h3>On YouTube</h3>');
    for (const v of yts) {
      h.push(`<p class="small"><span style="color:var(--pink)">▶</span> <a href="${esc(fmt.ytUrl(v.yt_id))}" target="_blank" rel="noopener">${esc(v.yt_title)} ↗</a> <span class="muted">(${fmt.fmtDur(v.yt_duration)} video)</span></p>`);
    }
  }
  const actions = [`<a href="${esc(s.song_url)}" target="_blank" rel="noopener">Open on Suno ↗</a>`];
  if (au) actions.push(`<a href="${esc(au)}" target="_blank" rel="noopener">Listen (mp3) ↗</a>`);
  if (yts.length) {
    actions.push(`<a href="${esc(fmt.ytUrl(yts[0].yt_id))}" target="_blank" rel="noopener" style="background:var(--pink);color:#fff">▶ Watch on YouTube ↗</a>`);
  }
  actions.push(`<a href="https://cdn1.suno.ai/${esc(s.id)}.mp4" target="_blank" rel="noopener">Lyric video (.mp4) ↗</a>`);
  actions.push(`<a href="https://cdn1.suno.ai/${esc(s.id)}.mp3" target="_blank" rel="noopener">Audio (.mp3) ↗</a>`);
  h.push(`<div class="actions">${actions.join('')}</div>`);
  return chrome(h.join('\n'));
}

module.exports = { trackBody };
