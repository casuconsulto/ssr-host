'use strict';
/**
 * explorer module — controller. thin by construction: routes wire
 * ctx -> lib/queries (model) -> templates (view) -> kit verbs.
 * suno explorer, server-rendered from ozmos.db. module #1.
 */
const { defineModule, route, page, json, notFound } = require('../../host');
const q = require('./lib/queries');
const fmt = require('./lib/format');
const { HEAD_EXTRA } = require('./templates/shell');
const { homeBody } = require('./templates/home');
const { trackBody } = require('./templates/track');
const { tracksIndexBody, lyricsBody, youtubeBody } = require('./templates/lists');

const PAGE_SIZE = 60;
const SITE = 'https://suno.casuconsulto.click';

function pageOpts(ctx, title, body, extra) {
  return page(ctx, {
    title,
    body,
    headExtra: HEAD_EXTRA,
    siteName: 'casuconsulto',
    ogImage: { src: `${SITE}/assets/og-image.png`, alt: 'suno explorer' },
    alternates: [{ href: '/api/songs.json', type: 'application/json', title: 'songs, json' }],
    ...(extra || {}),
  });
}

function paginate(ctx, rows, basePath) {
  const shown = Math.max(PAGE_SIZE,
    Number(ctx.query.shown) || PAGE_SIZE);
  const params = new URLSearchParams(ctx.query);
  let nextPageUrl = null;
  if (rows.length > shown) {
    params.set('shown', String(shown + PAGE_SIZE));
    nextPageUrl = `${basePath}?${params.toString()}`;
  }
  return {
    pageRows: rows.slice(0, shown),
    nextPageUrl,
    remaining: Math.max(0, rows.length - shown),
  };
}

async function home(ctx) {
  const filters = {
    q: ctx.query.q || '', model: ctx.query.model || '',
    origin: ctx.query.origin || '', vis: ctx.query.vis || '',
    link: ctx.query.link || '', yt: ctx.query.yt || '',
    sort: ctx.query.sort || 'new',
  };
  const flat = q.filteredSongs(filters);
  const groups = q.groupTakes(flat, filters.sort);
  const { pageRows, nextPageUrl, remaining } = paginate(ctx, groups, '/');
  const counts = q.counts();
  return pageOpts(ctx, 'suno explorer', homeBody({
    counts,
    modelBars: q.modelBars(),
    monthBars: q.monthBars(),
    origins: q.originCounts(),
    matchBreakdown: q.matchBreakdown(),
    dups: q.topDuplicatedTitles(5),
    filters,
    groups,
    pageGroups: pageRows,
    flatCount: flat.length,
    nextPageUrl,
    remaining,
  }), {
    url: `${SITE}/`,
    description: `Every generated track in ozmos's Suno library — ${counts.kept} tracks, ${counts.public} published — cross-linked to Drive lyric sheets and YouTube videos.`,
  });
}

async function track(ctx) {
  const song = q.songById(ctx.params.id);
  if (!song) return notFound(ctx, 'that track');
  const sibs = q.siblingsOf(song);
  const matches = q.matchesFor(song.id);
  return pageOpts(ctx, `${song.title || '(untitled)'} — suno explorer`,
    trackBody(song, sibs, matches), {
      url: `${SITE}/tracks/${song.id}`,
      description: `${song.title || '(untitled)'} · ${fmt.fmtDate(song.created_at)} · ${fmt.fmtDur(song.duration)} · ${song.visibility === 'public' ? 'published' : 'unpublished'} — ozmos suno catalog`,
      headExtra: HEAD_EXTRA
        + `\n<link rel="canonical" href="${SITE}/tracks/${song.id}" />`,
    });
}

async function tracksIndex(ctx) {
  const songs = q.allKeptLight();
  return pageOpts(ctx, 'all tracks — suno explorer',
    tracksIndexBody(songs, q.counts()), { url: `${SITE}/tracks/` });
}

async function lyrics(ctx) {
  const filters = {
    q: ctx.query.q || '', collection: ctx.query.collection || '',
    match: ctx.query.match || '',
  };
  const rows = q.lyricsList(filters);
  const { pageRows, nextPageUrl, remaining } = paginate(ctx, rows, '/lyrics');
  return pageOpts(ctx, 'drive lyrics — suno explorer', lyricsBody({
    counts: q.counts(), filters, rows, pageRows, nextPageUrl, remaining,
  }), { url: `${SITE}/lyrics` });
}

async function youtube(ctx) {
  const filters = { q: ctx.query.q || '', match: ctx.query.match || '' };
  const rows = q.youtubeList(filters);
  const { pageRows, nextPageUrl, remaining } = paginate(ctx, rows, '/youtube');
  return pageOpts(ctx, 'youtube — suno explorer', youtubeBody({
    counts: q.counts(), filters, rows, pageRows, nextPageUrl, remaining,
  }), { url: `${SITE}/youtube` });
}

async function songsJson(ctx) {
  const songs = q.allKeptLight().map((s) => ({
    id: s.id, title: s.title, created_at: s.created_at,
    duration: s.duration, model: s.model, type: s.type,
    origin: s.origin, status: s.status, song_url: s.song_url,
    cover_image_url: s.cover_image_url, liked: !!s.liked,
    visibility: s.visibility, style: s.style, lyrics: s.lyrics,
    match_count: s.match_count,
    matched_drive_titles: s.matched_drive_titles,
    audio_url: fmt.audioUrl(s),
    youtube: (s.youtube || []).map((v) => ({
      yt_id: v.yt_id, yt_title: v.yt_title, yt_duration: v.yt_duration,
    })),
  }));
  return json(ctx, { generated_at: new Date().toISOString(), songs });
}

module.exports = defineModule({
  name: 'explorer',
  hosts: [
    'suno.casuconsulto.click',
    'suno.preview.casuconsulto.click',
    'ssr-host.preview.casuconsulto.click',
    'localhost', '127.0.0.1',
    // verification handle only (api.casuconsulto.click/ssr-host)
    // until preview dns lands; absolute links assume root.
    'api.casuconsulto.click',
  ],
  auth: 'public',
  routes: [
    route('/', home),
    route('/tracks', tracksIndex),
    route('/tracks/:id', track),
    route('/lyrics', lyrics),
    route('/youtube', youtube),
    route('/api/songs.json', songsJson),
  ],
});
