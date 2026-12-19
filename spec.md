# ssr host — spec v0.1

working name `ssr-host`, oz can rename. drafted 2026-12-18, suno chat.
status: spec only, nothing built. canonical flips are oz's call.

## why

the suno explorer is served by a build chain that exists only because its
original host (vercel) couldn't run code:

ozmos.db → build_data_json.py → 11mb data.json → gen-suno-static.py →
2,467 pre-generated track pages → driver bundle.

vercel is out; everything already lives on one host (pond, kinesys, audio,
player api, caddy, driver bundles), so separate static builds buy no
redundancy. the static shape is actively breaking: tracks/ was dropped from
the prod bundle in the dec 13 migration and static track pages 404 on
canonical. meanwhile every property re-solves routing, auth, themes,
deploy, and supervision separately.

oz's call (dec 18): databases for all the things, server-side rendering
for all the things — one generalized backend ssr service shared by all
properties, each property a module that explains how to render itself.
node, because oz can read javascript and wants to be able to work in it;
latency is a non-issue for serving web content. this is the casu-mcp shape
(shared server, per-property endpoints) and the driver shape (shared
deploy, per-property manifests) applied to rendering.

## shape

one node process on the box, behind caddy. modules are folders the host
scans at boot; adding a property = drop in a folder + restart. restart is
seconds; preview/prod follows the existing driver/switch discipline.

### host owns (once, for every property)

- http server + routing by hostname/path to modules
- auth: passkey + passcode per the dec 17 ruling (every passcode service
  accepts passkeys), sessions, identity handed to modules in request ctx
- themes: the shared theme system applied uniformly; a module's pages
  must feel like themselves beyond palette-plus-font (standing rule)
- cache headers, error pages, request logging
- per-module fault isolation: a module throwing must not take siblings
  down (panic recovery around every module handler)
- supervision: systemd unit, restart-after-box-replacement discipline,
  same as pond
- static asset serving for module assets (css/js/images) with sane caching
- under-development pill on preview builds (standing rule)

### module contract

a module is a folder:

    modules/<name>/
      module.js        # manifest + route registration
      templates/       # render functions (js template literals or light engine)
      assets/          # css/js/images served by host
      data/            # module-owned db/files (or path config pointing at them)

module.js exports:
- `name`, `hosts` (which hostnames/paths it answers for), `auth`
  (`public` | `passcode` | `passkey`) per route or per module
- `routes`: list of { method, pattern, handler(ctx) }
- ctx: { req, params, query, identity, theme, log }
- handler returns { status, headers, html } or { status, json }

rules:
- modules own their data. the host never becomes a mega-database;
  each module keeps its own db/files.
- modules render html server-side. client js is progressive enhancement,
  not the rendering path. no-js and linkability are preserved by design.
- a module must be legible to oz: plain js, no framework magic he
  can't read. readability is a feature, not a preference.
- static fallback per property (standing rule): each module can export
  a snapshot; host-down must not mean content-gone for read-mostly
  properties.

### non-goals

- not a cms, not a page builder, not real-time. request in, html out.
- not a replacement for pond/kinesys/player-api (those are services with
  jobs and state machines, not rendering). they may become modules later
  only if the shape genuinely fits.
- no designing for the tenth property. explorer is module #1; a second
  property (journal or essays) proves the interface before it hardens.

## explorer module (module #1) — build plan

### what it replaces

data.json shipping, gen-suno-static.py, 2,467 committed html files, the
explorer-rebuild step in every new-track pipeline run, and the tracks/
404s. new track flow becomes: publish → insert row → mp3 syncs to ec2
audio (unchanged) → page already exists.

### data

- ozmos.db (12mb sqlite; suno_songs 2,899 rows, drive_lyrics, matches,
  youtube_links) moves to the box as the canonical copy, next to the
  host. vm copy becomes backup.
- write path: pipeline inserts land on the box db directly — small
  authenticated ingest route on the service, or ssh/sqlite. decide at
  build time; ingest route preferred (other tools can use it later).
- youtube_matched (131 entries) currently lives in the data.json build
  via sidecar files. migration step: audit youtube_links table vs
  data.json youtube_matched, import matched into the db so the handler
  queries one source. sidecars retire.
- audio_url: currently derived at build time from local mp3 presence.
  becomes data: pipeline records the audio filename on the row (or a
  media table) when the mp3 syncs to ec2; handler builds the
  audio.casuconsulto.click url from it. no filename → no player, same
  as today.
- generated-only filter becomes a query: keep iff type='generate' or
  origin='cover'. applied fresh every request; cannot go stale.

### routes (url parity with today)

- `GET /` — browse + search homepage, server-rendered. parity audit
  against current index.html: counts, filters (public, has-audio,
  has-youtube), search over title/lyrics/style.
- `GET /tracks/{id}.html` — track page, one template, on demand.
  `.html` suffix kept so existing links keep working.
- `GET /tracks/` — track index.
- `GET /api/songs.json` — optional json for tools/js enhancement;
  replaces shipping 11mb data.json to every visitor.
- module assets (css, cover images for featured) served by host.

### template port (faithful recreation rule)

port the current track page + homepage field-for-field from
gen-suno-static.py / index.html openSong: title, cover, native
<audio controls> + download link, lyrics, style, model, duration,
created, visibility, on-youtube link + watch button, same-title
sibling takes, drive lyric-sheet matches. same design direction,
rendered server-side. no google fonts (standing lesson). colorblind
rule: nothing by color alone.

### build sequence

1. host scaffold: routing, module loader, ctx, error isolation,
   logging, systemd unit, preview deploy through current driver route.
2. explorer module against a copy of ozmos.db on the box; youtube
   matched imported; audio filenames backfilled from current data.json.
3. preview at a preview hostname; parity verification vs live:
   counts (2,467 kept / 607 public / 608 audio / ym 131 at spec time),
   cat industrial page, a retro•stash track, a no-audio track, a
   private track, a sibling-take group, search, homepage counts.
   curl checks + real browser check; oz eyeball on his device is
   decisive for feel.
4. oz flips canonical when satisfied (his call, preview-first rule).
   suno.casuconsulto.click stops serving the static bundle.
5. pipeline brief updated: drop explorer rebuild; insert writes to
   box db; record audio filename at ec2 sync. "on the m00n" class of
   gap (public track missing from explorer) becomes impossible by
   construction once inserts land in the served db.
6. static snapshot export wired as fallback; gen-suno-static.py and
   data.json shipping retire; explorer source dir archived, not deleted.

### verification

- counts parity against live data.json at cutover, exact.
- every route class curl-checked; track page spot-checks in a real
  browser on preview before canonical is even discussed.
- insert a test row → page exists immediately, no restart. delete it →
  page 404s. that's the whole point; prove it.
- module fault test: a deliberately throwing route in a scratch module
  must not affect explorer responses.

## open questions (oz's calls)

- name. `ssr-host` is a placeholder.
- auth scope per property: explorer is public today; host auth exists
  for gated properties (notation queue etc.), not to gate the explorer.
- module #2 candidate: journal or essays (both currently one-file-per-
  item static by deliberate design — ssr must preserve their urls).
- ingest route vs ssh/sqlite for pipeline writes.
- whether tunes player eventually becomes a module or stays a service.

## risks

- fleet-shaped, not code-shaped: one more supervised service. mitigated
  by static fallbacks + the fact that everything is already on one host.
- interface over-design: mitigated by explorer-first, second-property
  proof, no tenth-property design.
- db canonical move: pipeline, pull scripts, and anything reading
  ozmos.db must be repointed in the same change or they silently read
  the stale vm copy. inventory readers before the move.

## amendment 2026-12-18 22:52 — built on ssr-kit, helper verbs

ssr-kit (ozmos343/ssr-kit, born dec 11 2026) already is the helper
library for this doctrine: plain commonjs, zero deps, node 18+ —
`createRouter`, `pageShell`, `escapeHtml`, `fetchJson`, badge injection,
cache-header and format-negotiation helpers, contract written down
(full html on arrival, data endpoints linked from source, ?format=,
edge cache not repo cache, honest failure, escape everything).

the kit was shaped for vercel: consumers vendor lib/*.js into api/_ssr/
and each project ships its own serverless function. the host inverts
that: one node process, modules require the kit directly, no vendoring,
no per-project function. ssr-host does not reinvent the kit; it grows
the kit a host mode. anything the kit already speaks, the host reuses.

oz's direction (dec 18): like the antigravity plugin helper — a helper
library that absorbs the boilerplate and speaks in the verbs you need
to get a module added. module authoring target, ~20 lines like the
kit's adoption example:

    const { defineModule, route, page, esc } = require('ssr-kit/host');

    module.exports = defineModule({
      name: 'explorer',
      hosts: ['suno.casuconsulto.click'],
      auth: 'public',
      routes: [
        route('/', async (ctx) => page(ctx, { title, body })),
        route('/tracks/:id.html', async (ctx) => { ... }),
      ],
    });

verbs the helper must cover so modules never touch raw http:
defineModule, route, page (shell+theme+badge+alternates), esc,
redirect, json, notFound, cache policy per route, ctx.identity,
ctx.theme, module asset serving, error isolation. if a module author
has to write boilerplate the kit could have eaten, the kit is missing
a verb — add the verb, don't document the workaround.

open: does ssr-kit absorb the host (kit repo grows host/), or does
ssr-host depend on ssr-kit as a library? leaning: kit absorbs it —
one church. oz's call.

## amendment 2026-12-18 23:02 — modules keep a lib/

oz: modules still have a lib directory; per-module specifics live there.

    modules/<name>/
      module.js        # thin: manifest + routes wiring verbs to lib
      lib/             # per-module specifics: queries, data shaping,
                       # render helpers only this property needs
      templates/       # page templates
      assets/          # css/js/images
      data/            # module-owned db/files (or path config)

the split: kit/host verbs are the shared language; lib/ is where a
property's own logic lives, in plain js oz can read. module.js should
stay small enough to understand at a glance — if it grows logic, that
logic belongs in lib/. explorer example: lib/queries.js (generated-only
filter, sibling takes, search), lib/track-page.js (field shaping),
module.js just wires routes to them.

## amendment 2026-12-18 23:02 — mvc mapping

oz's framing, adopted: templates are the V, lib/ is the M, module.js
is the C.

- model (lib/): queries, data shaping, domain logic. knows the db,
  knows nothing about http.
- view (templates/): dumb. data in, html out. no queries, no logic
  beyond presentation.
- controller (module.js): routes + wiring. takes ctx, calls the
  model, hands the result to the view, returns through kit verbs.
  thin by construction.

the kit/host sits under all three: routing, auth, themes, cache,
error isolation — the framework the mvc lives inside.

## amendment 2026-12-18 23:03 — extensionless links

oz: allow links without the .html extension. /tracks/{id} and
/tracks/{id}.html both serve the track page. extensionless is the
canonical form the site links to; .html keeps working forever for
old links (serve directly or 301 to extensionless — decide at build,
default serve both, canonical tag points extensionless). same rule
generalizes: no module route should require a file extension to work.

## amendment 2026-12-18 (build): decisions the build made

- kit vendored into this repo (`kit/`, all four lib files;
  ssr-kit vendor.sh omits badge.js, kit repo should fix).
  kit-absorbs-host vs dependency stays oz's call.
- preview deploy = driver service channel on ec2 (registry entry
  `ssr-host`), tasks-preview pattern. preview hostname needs an
  explicit porkbun A record to ec2; wildcard preview dns points
  at cloudzy. api.casuconsulto.click/ssr-host handle is
  verification-only until dns lands.
- explorer data: `youtube_matched`/`youtube_unmatched` tables
  imported from data.json; pre-existing `youtube_links` (115,
  114 overlapping) left untouched. `audio_file` column on
  suno_songs, audio urls rebuilt by handler.
- homepage counts computed from db (static copy's hardcoded nov
  numbers retired). search/filters/sort = GET form, no-js.
- routes beyond spec minimum: /lyrics, /youtube (tabs parity).
