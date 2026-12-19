# build record — ssr host + explorer module #1

built 2026-12-18 night (oz: "do the ssr thing", 23:26 cst).
preview only. canonical suno.casuconsulto.click untouched;
flip is oz's call after his eyeball.

## what exists

- host: `server.js` + `host.js` verbs (defineModule, route, page,
  json, notFound, redirect, esc), module loader with load-failure
  isolation, host-header routing (single-module fallback for
  preview), .html stripping (extensionless canonical), trailing
  slash normalization, /assets/ serving, /.deploy-token serving,
  request logging, preview pill + noindex + no-store.
- kit/: vendored ssr-kit lib (html, router, fetch, badge).
  note: ssr-kit scripts/vendor.sh omits badge.js — vendored all
  four here; kit repo should fix vendor.sh.
- explorer module: mvc. lib/queries.js (generated-only filter as
  sql, filters/search/sort/grouping parity with index.html js),
  lib/format.js, lib/db.js (node:sqlite, WAL). templates home /
  track / lists ported field-for-field from gen-suno-static.py +
  index.html. routes: /, /tracks, /tracks/:id (+.html), /lyrics,
  /youtube, /api/songs.json. controls are a GET form (no-js).
- scratch module: /boom throws; gated by SSR_ENABLE_SCRATCH=1,
  enabled on preview for the isolation proof.
- scripts/import-data.js: db-copy migration (audio_file backfill,
  youtube_matched + youtube_unmatched tables).

## data parity (measured, local + box copy)

import from data.json (built 2026-12-18) into ozmos.db copy:
kept 2,467 · public 607 · audio 608 · youtube_matched 131 ·
youtube_unmatched 46. exact vs data.json. audit: pre-existing
youtube_links table has 115 rows, 114 overlap youtube_matched;
1 link only in youtube_links, 17 matched only in data.json.
handler reads youtube_matched (data.json was the served truth);
youtube_links left untouched for oz to reconcile at canonical move.
live data.json curl from the vm truncated at 598kb (proxy), so
parity authority is the local built-2026-12-18 file the pipeline
deployed that evening with the same counts.

homepage numbers are computed from the db, so they differ from the
static homepage's stale hardcoded nov numbers (2,881/590/109...).
that is the point; copy shape preserved.

## proofs (local, curl-level; no browser available to builder)

- /, /tracks, /tracks/, track extensionless + .html, /lyrics,
  /youtube, /api/songs.json, /assets/explorer.css: 200.
  unknown track id: 404.
- cat industrial page: audio player + download, lyrics, style.
- search ?q=cat+industrial: 1 entry · 1 clip. sibling group
  "nothing important": 37 takes.
- insert test row into db copy → page 200 immediately, no
  restart; delete → 404.
- scratch /boom → 500 honest page; explorer / still 200 after.
- node --test: 3/3 (extensionless, preview pill, isolation).

## deploy

driver service channel, registry entry `ssr-host` (deploy-budget):
ec2 ubuntu@54.204.96.124, /home/ubuntu/ssr-host, unit ssr-host,
:8032, SSR_PREVIEW=1. db copy placed at
modules/explorer/data/ozmos.db as box data (never in sync sets).
caddy: ssr-host.preview.casuconsulto.click site + api handle
/ssr-host* (verification only; absolute links assume root).

blocker for the public preview url: ssr-host.preview currently
resolves via wildcard to cloudzy (172.86.85.253). needs an explicit
porkbun A record to ec2 54.204.96.124 (tasks.preview precedent).
porkbun is browser work — parent/oz lane. caddy site is already in
place; cert issues automatically once dns lands.

## decisions made at build time (spec amendments)

- kit vendored into ssr-host (kit/); kit-absorbs-host question
  stays oz's call, nothing here blocks either direction.
- youtube_matched imported as its own table; youtube_links kept.
- audio filename on the row (audio_file column), url rebuilt.
- model filter gains "no model" via __none; origin upload option
  dropped from filter (kept set has none; count would read 0).
- homepage featured OC covers copied into module assets; featured
  links go to track pages instead of suno.com.
- theme system: kit themeScript (dark/light) for now; full casu
  themes boot is host-level future work, ctx.theme placeholder.

## waiting on oz

canonical flip · db canonical move + pipeline write path ·
static retirement · dns A record · name (ssr-host placeholder) ·
kit-absorbs-host call · module #2 candidate.

## deploy outcome (2026-12-18 night)

driver service deploy succeeded second attempt (first failed
health: api host missing from explorer hosts list, fixed
7f56830). token observed live at
api.casuconsulto.click/ssr-host/.deploy-token, commit 7f56830.
box proofs repeated on ec2: insert row -> 200 no restart,
delete -> 404; scratch /boom 500, explorer / 200 after.
parity curls via api handle all 200 (home, tracks, cat
extensionless + .html, retro feb track, private track, lyrics,
youtube), unknown id 404, search 1 entry/1 clip.
public preview url still waits on the porkbun A record.
