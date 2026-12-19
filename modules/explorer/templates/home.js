'use strict';
/** home.js — explorer view: catalog homepage + songs list.
 *  ported from index.html (header, kpis, featured, catalog shape,
 *  matching/gaps cards, songs controls + group rows). counts are
 *  computed from the db at request time — the static homepage's
 *  hardcoded nov numbers were stale; that is the point of ssr.
 *  controls are a plain GET form: search/filters/sort work no-js. */
const { esc } = require('../../../host');
const fmt = require('../lib/format');
const { chrome } = require('./shell');

const FEATURED = [
  ['e7776b88-076c-48a6-b6d8-a0f38453eeea', 'feat0.jpg', 'OC#19: apotheosis', 'Nov 10, 2026 · 5:06'],
  ['12b64caf-c0d9-42d0-8610-becf68506745', 'feat1.jpg', 'OC#18: in tension', 'Nov 6, 2026 · 4:35'],
  ['673f53df-bbb9-414a-adfe-cb8daa3154b5', 'feat2.jpg', 'OC#17: eye dr.', 'Nov 4, 2026 · 4:32'],
  ['4b8e8e24-0510-4fa3-86b6-eafeacf82a03', 'feat3.jpg', 'OC#16: spec(tac)ular', 'Nov 3, 2026 · 5:35'],
  ['1802274b-6da7-46ab-b922-5684148036a7', 'feat4.jpg', 'OC#15: demarcation [sacred coupon]', 'Oct 30, 2026 · 5:02'],
  ['f990d984-1665-4e36-9df9-dcf433eeae57', 'feat5.jpg', 'OC#14: ex post facto', 'Oct 29, 2026 · 4:20'],
];

const n = (x) => Number(x).toLocaleString('en-US');

function tabs(active, c) {
  const tab = (href, label, count, key) =>
    `<a class="tab" role="tab" aria-selected="${active === key}" href="${href}">${label} <span class="cnt">(${n(count)})</span></a>`;
  return '<div class="tabs" role="tablist" aria-label="Explorer views">'
    + tab('/', 'Songs', c.kept, 'songs')
    + tab('/lyrics', 'Drive Lyrics', c.driveLyrics, 'lyrics')
    + tab('/youtube', 'YouTube', c.ytMatched + c.ytUnmatched, 'youtube')
    + '</div>';
}

function takeRow(t, i) {
  const ytLinks = (t.youtube || []).map((v) =>
    `<a href="${esc(fmt.ytUrl(v.yt_id))}" target="_blank" rel="noopener" style="color:var(--yt)">▶ YouTube</a>`).join('');
  const au = fmt.audioUrl(t);
  return '<div class="take"><div>'
    + `<strong>Take ${i + 1}</strong>${t.liked ? ' ♥ liked' : ''}`
    + `${t.visibility !== 'public' ? ' · unpublished' : ''}`
    + ` · ${esc(fmt.fmtDate(t.created_at))} · ${esc(t.model || 'no model')} · ${fmt.fmtDur(t.duration)}<br>`
    + `<span class="tid">Clip ID <code>${esc(t.id)}</code></span></div>`
    + '<div class="take-links">'
    + `<a href="${esc(t.song_url)}" target="_blank" rel="noopener">Suno ↗</a>${ytLinks}`
    + `<a href="https://cdn1.suno.ai/${esc(t.id)}.mp3" target="_blank" rel="noopener">MP3</a>`
    + `<a href="https://cdn1.suno.ai/${esc(t.id)}.mp4" target="_blank" rel="noopener">MP4</a>`
    + (au ? `<a href="${esc(au)}" target="_blank" rel="noopener">Audio ↗</a>` : '')
    + `<a href="/tracks/${esc(t.id)}">Details →</a>`
    + '</div></div>';
}

function groupRow(g) {
  const s = g.primary;
  const linkedTake = g.takes.filter((t) => t.match_count > 0)[0];
  const anyLiked = g.takes.some((t) => t.liked);
  const models = [...new Set(g.takes.map((t) => t.model || 'no model'))];
  const origins = [...new Set(g.takes.map((t) => fmt.originLabel(t.origin)))];
  const ytSeen = new Map();
  for (const t of g.takes) {
    for (const v of t.youtube || []) ytSeen.set(v.yt_id, v);
  }
  const ytVideos = [...ytSeen.values()];
  const pubN = g.takes.filter((t) => t.visibility === 'public').length;
  const visPill = pubN === g.takes.length ? ''
    : pubN === 0 ? ' <span class="pill warn">unpublished</span>'
      : ' <span class="pill warn">+ unpublished takes</span>';
  const ytStrip = ytVideos.length
    ? '<div class="yt-strip"><span class="yt-label">▶ YOUTUBE</span>'
      + ytVideos.map((v) => `<a href="${esc(fmt.ytUrl(v.yt_id))}" target="_blank" rel="noopener">${esc(v.yt_title)} ↗</a>`).join('')
      + '</div>' : '';
  const multi = g.takes.length > 1;
  const tile = s.cover_image_url
    ? `<span class="tile"><img src="${esc(s.cover_image_url)}" alt="" loading="lazy"></span>`
    : `<span class="tile">${esc(fmt.initials(g.title))}</span>`;
  const a = fmt.fmtDate(g.first_at);
  const b = fmt.fmtDate(g.last_at);
  const range = a === b ? a : `${a} – ${b}`;
  return '<div class="group"><div class="ghead">'
    + `<a class="gmain" href="/tracks/${esc(s.id)}">${tile}<span>`
    + `<span class="title">${esc(g.title || '(untitled)')}${anyLiked ? ' ♥' : ''}</span><br>`
    + `<span class="sub">${g.takes.length} take${multi ? 's' : ''} · ${esc(range)} · ${esc(models.join(' / '))}</span><br>`
    + `<span class="pill ${linkedTake ? 'linked' : ''}">${linkedTake ? `linked · ${esc((linkedTake.matched_drive_titles || [])[0] || '')}` : 'unlinked'}</span> `
    + `<span class="pill">${esc(origins.join(' / '))}</span>${visPill}`
    + (ytVideos.length ? ` <span class="pill yt">▶ YouTube${ytVideos.length > 1 ? ` ×${ytVideos.length}` : ''}</span>` : '')
    + `</span><span class="right">${esc(fmt.fmtDur(s.duration))}</span></a>`
    + '</div>' + ytStrip
    + (multi
      ? `<details class="takes"><summary class="gtoggle">${g.takes.length} takes ▾</summary>`
        + g.takes.map((t, i) => takeRow(t, i)).join('') + '</details>'
      : '')
    + '</div>';
}

function options(list, current) {
  return list.map(([value, label]) =>
    `<option value="${esc(value)}"${value === current ? ' selected' : ''}>${esc(label)}</option>`).join('');
}

function homeBody(d) {
  const c = d.counts;
  const unpublished = c.kept - c.public;
  const maxModel = Math.max(...d.modelBars.map((m) => m.n), 1);
  const maxMonth = Math.max(...d.monthBars.map((m) => m.n), 1);
  const f = d.filters;
  const h = [];
  h.push('<h1><span class="banded" data-text="SUNO">SUNO</span> <span class="ht-fade">EXPLORER</span></h1>');
  h.push(`<p class="lede">Every generated track in <strong>ozmos</strong>’s Suno library — the AI music platform where he writes the lyrics and style prompts and directs the takes — cross-linked to the lyric sheets he wrote in Drive and the videos he posted to YouTube. That means the ${n(c.public)} tracks he published <em>and</em> the ${n(unpublished)} he never posted: “unpublished” on Suno only means unlisted, and every one of them still opens and plays from its link here. Deathcore collides with big-band jazz, phonk, plunderphonics and chopped-and-screwed hip-hop; almost nothing here sits in one genre for long. Search the whole catalog, compare alternate takes, read the original lyric sheets and style prompts, and listen on Suno or YouTube.</p>`);
  h.push(`<p class="small" style="margin-top:12px">plain index? <a href="/tracks/">browse all ${n(c.kept)} tracks — A–Z</a> · every track also has its own page.</p>`);
  h.push('<div class="kpis" aria-label="Catalog totals">'
    + `<div class="kpi"><b>${n(c.kept)}</b><span>generated tracks in the catalog</span></div>`
    + `<div class="kpi"><b>${c.hours.toFixed(1)} hrs</b><span>of audio, published + unpublished</span></div>`
    + `<div class="kpi"><b>${n(unpublished)}</b><span>unpublished tracks (the other ${n(c.public)} are published)</span></div>`
    + `<div class="kpi"><b>${n(c.driveLyrics)}</b><span>Drive lyric sheets</span></div>`
    + `<div class="kpi"><b>${n(c.matchedClips)}</b><span>clips linked to a lyric sheet</span></div>`
    + `<div class="kpi"><b>${n(c.ytTracks)}</b><span>tracks also posted as YouTube videos</span></div>`
    + '</div>');

  h.push('<section aria-label="Latest in the OC series">'
    + '<h2 class="banded" data-text="Latest in the OC series">Latest in the OC series</h2>'
    + '<p style="color:var(--muted);font-size:14.5px;max-width:66ch;margin-bottom:14px">The numbered OC tracks are the current run — each one a new collision of styles built on the last. Newest first; tap a cover to listen on Suno.</p>'
    + '<div class="feat">'
    + FEATURED.map(([id, img, title, meta]) =>
      `<a href="/tracks/${id}"><img src="/assets/covers/${img}" alt="Cover art for ${esc(title)}" loading="lazy" /><div class="ft"><b>${esc(title)}</b><span class="mono">${esc(meta)}</span></div></a>`).join('')
    + '</div></section>');

  h.push('<section aria-label="Catalog shape"><div class="grid2">'
    + '<div class="card"><h2 class="banded" data-text="Tracks by Suno model">Tracks by Suno model</h2>'
    + d.modelBars.map((m) =>
      `<div class="bar-row"><span class="mono">${esc(m.model)}</span><div class="bar-track"><div class="bar-fill" style="width:${(100 * m.n / maxModel).toFixed(1)}%"></div></div><span class="n">${n(m.n)}</span></div>`).join('')
    + '<p style="font-size:13px;color:var(--muted);margin-top:10px">Counts computed from the catalog database at request time — generated tracks only (uploads live outside this catalog).</p></div>'
    + '<div class="card"><h2 class="banded" data-text="Tracks by month created">Tracks by month created</h2>'
    + '<div class="months">'
    + d.monthBars.map((m) =>
      `<div class="month"><b>${n(m.n)}</b><div class="col" style="height:${Math.max(4, Math.round(90 * m.n / maxMonth))}px"></div><small>${esc(m.month)}</small></div>`).join('')
    + '</div><p style="font-size:13px;color:var(--muted);margin-top:10px">The catalog starts in late February 2026 and barely pauses.</p></div>'
    + '</div></section>');

  const mb = Object.fromEntries(d.matchBreakdown.map((r) => [r.verdict, r.n]));
  h.push('<section aria-label="How the cross-links work"><div class="grid2">'
    + '<div class="card"><h2 class="banded" data-text="How the matching worked">How the matching worked</h2>'
    + `<p class="small">Each Drive lyric sheet was matched against the Suno library. That makes ${n(c.matchLinks)} links covering ${n(c.matchedClips)} clips:</p>`
    + '<ul class="tight small">'
    + `<li><strong>${n(mb.confident || 0)}</strong> — title match, confident</li>`
    + `<li><strong>${n(mb.lyric_only_confident || 0)}</strong> — lyrics-only match, confident</li>`
    + `<li><strong>${n(mb.link_confirmed || 0)}</strong> — confirmed via a Suno link inside the Drive file</li>`
    + `<li><strong>${n(mb.title_match_lyrics_weak || 0)}</strong> — title match with weak lyric overlap</li>`
    + '</ul>'
    + `<p class="small" style="margin-top:10px">Every track also carries an <strong>origin</strong> tag from Suno’s own library filter: <strong>${n(d.origins.cover)} covers</strong>, ${n(d.origins.extension)} extensions, ${n(d.origins.remaster)} remasters against ${n(d.origins.plain)} plain generations. Filter by origin — or by published vs. unpublished — in the Songs list below.</p></div>`
    + '<div class="card"><h2 class="banded" data-text="Known gaps — nothing hidden">Known gaps — nothing hidden</h2>'
    + '<ul class="tight small">'
    + `<li><strong>${n(c.kept - c.matchedClips)} clips are unlinked</strong> — experiments and alternate takes with no Drive lyric sheet.</li>`
    + `<li><strong>${n(c.noLyrics)} tracks carry no lyrics text</strong> — instrumentals and takes generated without a lyric sheet on Suno’s side.</li>`
    + '<li><strong>Origins are tagged, sources aren’t</strong> — Suno says which clips are covers, but never which source clip one was made from.</li>'
    + `<li><strong>${n(c.ytUnmatched)} YouTube videos never matched a clip</strong> — talks, edits, and alternate versions. They’re all listed in the YouTube view, marked “no Suno match.”</li>`
    + '</ul></div></div></section>');

  h.push(tabs('songs', c));
  h.push('<section id="viewSongs" style="margin-top:0">'
    + '<form class="controls" method="get" action="/">'
    + `<div><label for="q">Search title, style or lyrics</label><input id="q" name="q" type="search" value="${esc(f.q)}" placeholder="e.g. apotheosis, phonk, throat singing…"></div>`
    + `<div><label for="fModel">Model</label><select id="fModel" name="model">${options([['', 'All models'], ...d.modelBars.map((m) => [m.model === 'no model' ? '__none' : m.model, `${m.model} (${n(m.n)})`])], f.model)}</select></div>`
    + `<div><label for="fOrigin">Origin</label><select id="fOrigin" name="origin">${options([
      ['', 'All origins'],
      ['cover', `Cover (${n(d.origins.cover)})`],
      ['extension', `Extension (${n(d.origins.extension)})`],
      ['remaster', `Remaster (${n(d.origins.remaster)})`],
      ['__plain', `Plain generation (${n(d.origins.plain)})`],
    ], f.origin)}</select></div>`
    + `<div><label for="fVis">Visibility</label><select id="fVis" name="vis">${options([
      ['', 'Published + unpublished'],
      ['public', `Published only (${n(c.public)})`],
      ['private', `Unpublished only (${n(unpublished)})`],
    ], f.vis)}</select></div>`
    + `<div><label for="fLink">Lyric link</label><select id="fLink" name="link">${options([
      ['', 'All tracks'], ['linked', 'Linked to a Drive lyric'],
      ['unlinked', 'Unlinked'], ['liked', '♥ Liked only'],
    ], f.link)}</select></div>`
    + `<div><label for="fYt">YouTube</label><select id="fYt" name="yt">${options([
      ['', 'All tracks'],
      ['yes', `▶ On YouTube (${n(c.ytTracks)} tracks)`],
      ['no', 'Not on YouTube'],
    ], f.yt)}</select></div>`
    + `<div><label for="fSort">Sort</label><select id="fSort" name="sort">${options([
      ['new', 'Newest first'], ['old', 'Oldest first'], ['title', 'Title A–Z'],
      ['long', 'Longest first'], ['takes', 'Most takes first'],
    ], f.sort)}</select></div>`
    + '<div><label aria-hidden="true">&nbsp;</label><button class="tab" type="submit">Apply filters</button></div>'
    + '</form>'
    + `<div class="result-meta"><span>${n(d.groups.length)} entr${d.groups.length === 1 ? 'y' : 'ies'} · ${n(d.flatCount)} clip${d.flatCount === 1 ? '' : 's'} match your filters</span>`
    + '<span>Every clip with the same title shares one entry — expand “takes” under it to compare them, oldest first.</span></div>'
    + '<div class="list">'
    + (d.pageGroups.length
      ? d.pageGroups.map(groupRow).join('')
      : '<div class="empty">No tracks match. Try clearing the search or a filter.</div>')
    + '</div>'
    + (d.nextPageUrl
      ? `<p><a class="loadmore" href="${esc(d.nextPageUrl)}">Show more entries (${n(d.remaining)} remaining)</a></p>`
      : '')
    + '</section>');
  h.push(`<footer><p>Most-duplicated titles: ${d.dups.map((x) => `${esc(x.t)} ×${x.n}`).join(' · ')}</p>`
    + '<p style="margin-top:6px">Rendered server-side from the catalog database at request time. This page lists generated tracks — published and unpublished alike. Unpublished tracks were never posted to his public profile, but Suno still serves them to anyone holding the link. Published tracks also carry a local audio copy, which plays right in the track’s page with no Suno app needed.</p></footer>');
  return chrome(h.join('\n'), 'ozmos · Suno catalog');
}

module.exports = { homeBody, tabs, options, n };
