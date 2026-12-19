# infrastructure audit — 2026-12-18

oz, 2026-12-18 23:27 cst: look over the entire infrastructure, find what
can move to the new ssr pattern, check all existing processes for
old-pattern ones to remove/replace. audit + plan only; no migrations or
deletions in this pass. pattern: `~/workspace/ssr-host/spec.md` (node ssr
host on ssr-kit, per-property mvc modules, databases on the box, render
on demand, no pre-generated pages, no shipped data.json, extensionless
links, preview-first, canonical flips oz's call). explorer module #1 is
being built in parallel; this audit does not touch it.

method: three read-only slices — registry/driver/box live truth (ssh to
cloudzy direct, ec2 inferred, curl spot checks), property shapes
(find/grep/du over vercel-apps + blog + toys), processes (cron.list +
hooks.list authority, script census). builds on
`~/workspace/architecture-sweep-2026-12-18.md` (same day, 11:33 cst);
where this conflicts with the sweep, this wins — much of the sweep's
top-of-order was implemented the same evening.

## headline

1. **five-plus canonicals are down right now.** journal, essays, themes,
   game, wiki, docs all 404 on canonical; daily 502s. measured root
   cause: tonight's vercel-exit caddy cutover (Caddyfile mtime 19:43)
   pointed those canonicals at `file_server` over `/srv/preview/<x>/dist`,
   and those trees are `drwxrws--- tacitus:tacitus`, index.html 640 —
   caddy (uid 999) cannot read them. docs proxies to preview-docs:8011
   without prefix rewrite. fix is small (perms/chgrp or readable copies
   + docs rewrite + daily 502 look) and ahead of any ssr-host work.
   confidence: high (status + perms + process user measured).
2. **the sweep's hazards mostly got fixed dec 18 evening.** driver
   `--channel prod` hard-refuses, bare deploy defaults preview/service,
   new-project births box-shaped entries, dash-refresh cron body
   rewritten (vercel/env-pull explicitly forbidden), canonical
   deploy-hub.sh/deploy-daily.sh deleted, registry legacy entries 26→0,
   prod channel 11→0, orphans resolved, hardchats kv shim retired to
   direct sqlite (code-level; ec2 env unverified, ssh blocked).
3. **what remains for the ssr pattern:** 4,695 pre-generated committed
   html pages across 8 trees and ~18.1mb of shipped data.json in
   A-class properties; exactly 2 vendored ssr-kit copies (byte-identical,
   cad-pems in daily + hub — one module deletes a copy of each);
   snapshot-rebuild crons (tunes-add-rebuild, queue-card-refresh,
   dash space/shell legs); one live hook still wired to a vercel deploy
   (wordspace); stale copies of dead deploy scripts in scratch/clone
   trees (~70 tunes-add-rebuild copies, 5-6 deploy-hub.sh copies).
4. **two boxes, not one.** cloudzy (`tacitus@cloud.casuconsulto.click`,
   hostname ozmos, node v18.19.1, disk 77% / 5.4g free) holds caddy +
   rendering; ec2 (`ubuntu@54.204.96.124`) holds api services
   (deploy-budget/ssr-router, registry-api, tasks, cads, agenda, digest,
   discourse, blog-api, player-api, hardchats-relay). ec2 ssh was
   unreachable tonight (proxy banner timeout; nested from cloudzy also
   timed out — sg allowlist presumably). ec2 facts are registry+headers,
   confidence medium. spec language "databases on the box" needs a
   which-box answer per module; explorer spec says next to the host.
5. **two registries share a name.** deploy registry
   (`~/workspace/deploy-budget/registry.json`, 62 entries) vs registry-api
   public catalogue (`api.casuconsulto.click/registry/projects.json`, 38
   projects, updated dec 16, no deploy fields). partial slug overlap by
   design; catalogue is stale relative to deploy registry.

## counts by class

properties classified (vercel-apps 27 + blog + toys): **A ssr-module
candidate 11** (suno-explorer, essays-reader, journal-reader,
living-wiki-explorer, lyrics-database, music, art-plates, queue-viewer,
daily, projects-hub hub+cad-pems, rng; dashboard A-but-last-wave makes
12), **B stays service 6** (approve, kinesys, player, blog, themes
contract service, markus-mirror endpoint), **F fine static 8**
(cybergnosis, gigglebitch main, ipa-playground, ozmos-343, recomp,
renoise, rhymecrafter, wordspace, toys — 9 counting toys), **C stale
copy 5+** (irc-bouncer, themes copy, ozmos-343 copy, renoise copy,
player-* scratch copies), **D unknown 1** (orchestration) + named
unknowns below. registry: 62 entries, 36 still carry `vercel_project`,
30 ship `vercel.json` in deploy_set (shim routing spec), 24 service-only,
29 preview-only, 9 preview+service, 0 prod. ssr-router: 30 projects —
bundle 20, middleware 6, canonical-shell 3, ssr 1. crons: 68 total
(25 system, 34 enabled user, 9 disabled), 2 hooks (1 enabled).

## class A — ssr module candidates

| property | host / urls to survive | current shape | data | size | wave |
|---|---|---|---|---|---|
| suno-explorer | suno.casuconsulto.click `/tracks/<id>.html` ×2,468 | 2,469 html committed, data.json 11.0mb | ozmos.db (vm) | M | **#1, building** |
| essays-reader | essays… `/essays/<slug>.html` ×23 | 25 html, build_static.js, middleware, no bundle; **canonical 404 tonight** | essays-source.json 304kb | S | **#2 candidate** (spec) |
| journal-reader | journal… `/entries/<slug>.html` ×46 | 47 html, build_static.js, kv search; **404 tonight** | journal-public corpus, search-source 108kb | S–M | #2 alternate |
| queue-viewer | queue… `/snapshot/items/*.html` ×82 | 93 html snapshot of live queue, stale by construction | drive folders via service acct + 472kb snapshot | M | early — textbook: live data, pre-generated pages; also not in registry |
| daily | daily… `/`, `/cad-pems`, `/lifelog.json` | already ssr, vendored kit; **502 tonight** | cads-api fetch at request; lifelog fallback snapshot | S | early — port handler to verbs, deletes one kit copy |
| projects-hub (hub+cad-pems) | casuconsulto.click `/`, `/hub.json`, `/cad-pems` | hub ssr at runtime, cad-pems vendored kit, ×4 fallback copies | registry api + 68kb snapshot fallback | S | early — deletes second kit copy + fallback dupes |
| rng | rng… `/s/:slug`, `/api/*` | already request-rendered, 5 api js | generated at request, no db | S–M | early — mostly wiring |
| lyrics-database | lyrics… `/lyrics/*.html` ×261 | 262 html, data.json 1.06mb | shipped data.json | S–M | mid |
| art-plates | plates… `/plates/<n>.html` ×33 | 34 html, META literal baked in index | baked literal, no api | S–M | mid (extract META first) |
| music | music… `/track/<id>/` ×626, `/api/music/*` | 627 html, data.json 0.21mb, notes/counts kv + auth | nov 27 manifest (hardcoded path), upstash kv | M | mid (manifest→db, kv→sqlite, auth) |
| living-wiki-explorer | wiki… `/entries/<slug>.html` ×936, branches, plates | 1,147 html, data.json 5.37mb; **404 tonight**; wiki host also claimed by docs-site in registry | crawl-built data.json | M | mid — second-largest tree; resolve host collision first |
| dashboard | dashboard… `/`, `/view`, `/api/dashboard/*` | 2 generated shells (6,325+6,171 lines), 15 api js, live sections, kv file-shim, seed fallback | live fetch/compute + kv shim | L | **last** — host auth (passkey/passcode, dispatch) must exist first |
| gigglebitch presets | glitch… `/presets/*.html` ×78 | 79 html committed | primitives.json 44kb | S | opportunistic, presets subtree only |

deliberate-design note: essays/journal/wiki one-file-per-item no-js was
oz's dec 5/10 design; under the new pattern presentation stays no-js and
linkable, committed files die. urls survive extensionless + .html.

## class B — stays a service (why not rendering)

- **player/tunes** — ssr already on box, state machine (radio, counts,
  notes, add queue). remainder is seed→runtime library source
  (`_tracks.js` 4.1mb + `_meta.js` 1.3mb baked in code, data.json
  4.2mb), not a module port. spec non-goal stands.
- **kinesys** — jobs service (:8001) + react client; strategies in kv.
  not a rendering problem.
- **blog** — python sqlite+ssr on box, static export deliberate fallback
  same renderer. model citizen; node-ify only for uniformity, no
  freshness gain.
- **approve** — auth/realtime approval ui over mcp relay; shell could be
  a module, the work is the relay contract. not in registry (gap).
- **themes** — contract + generated bundles; generation at build is the
  point. canonical source `~/workspace/themes`; vercel-apps copy is C.
- **markus-mirror** — gemini sse streaming endpoint is the work; static
  pages A-shaped but small.
- **pond, cads, tasks, agenda, digest, discourse, registry-api,
  deploy-budget, hardchats-relay, bownser, casu-mcp, bidipoqo** —
  jobs/state services on ec2/cloudzy; target architecture already.
  hardchats kv: direct sqlite per code dec 18, upstash fallback-only;
  ec2 env unverified.

## class C — old-pattern processes to remove/replace

ranked by hazard. evidence in slice reports; canonical paths verified,
copies grep-level where noted.

**can still be run and do damage**
1. wordspace vercel deploy wired into live wake-spool hook:
   `etymology-explorer/build/deploy-wordspace.sh:28,44` vercel deploy
   --prod; hook prompt orders it. only remaining scheduled-path vercel
   deploy. → driver ingest bundle now, module later; update hook prompt.
2. deploy-hub.sh copies ×5-6 in github-sync/kanban/readme-voice clones:
   `.vercel` required set + `vercel deploy --prod` against live source.
   → delete copies; driver/registry only.
3. scratch tunes-add-rebuild copies ×~70: pre-exit versions in undated
   scratch dirs; running one rebuilds player from stale tree + deploys.
   → archive scratch trees wholesale.
4. suno build_data_json.py carry-over: snapshot-of-snapshot, hardcoded
   OUT name + sidecars in code; documented re-adding a taken-down track
   (dec 9b). → retires with explorer module (spec steps 5-6).

**stale but load-bearing until replacement**
5. tunes-add-rebuild daily cron: poll + build.py + 2 deploys to refresh
   baked seed; added downloads already merge live. → player seed to
   runtime source, then cron dies. don't retire early.
6. muse-dash-refresh snapshot legs: space snapshot + shell sync +
   fallback ingest; dashboard itself decoupled, vercel/env-pull gone.
   → space fetches live view-data or dashboard module; server-side
   last-good.
7. queue-card-refresh hourly + queue-viewer build-snapshot.py. →
   queue ssr module; snapshot = fallback export only.
8. publish-time generators: living-wiki build_data.py (+2 copies),
   music/build.py (hardcoded nov 27 manifest), gen-wiki-static.js,
   theme builders ×~10 + sync-shared/sync-themes vendoring. → modules
   when touched; host-owned themes kills sync vendoring.
9. polling: irc-mention 5m + tcpdirect 15m (bouncer ws exists),
   folder polls (space-recordings, stems). watchdogs excluded —
   vm-replacement recovery, needs supported startup path, not push.
10. shared vercel-shim unit (cloudzy :8090): dashboard/hub/music/rng/
    themes/daily fn routes in one node process — restart blast radius
    still stands. ssr-host absorption or per-service units.
11. dead caddy routes: `@archive`→8014, `/bownser*`→8015 nothing
    listening; baph.preview vhost without registry entry;
    queue.casuconsulto.click deliberate 404 ("queue retired") while
    queue-viewer source + queue-card cron still exist — reconcile:
    retired or not?

**harmless sediment**
12. suno: 11 data.json.new-*.json + .baks (~130mb in explorer assets —
    deploy_set includes assets/, whether .baks ship unverified),
    insert_take44.py, add_drive_links.py (drive fields stripped dec 8,
    still documented as re-run step), media-manifest.json stale.
13. stale property copies: vercel-apps/irc-bouncer (dec 11),
    themes/ozmos-343/renoise-tracker copies (registry points elsewhere),
    player-themes-reskin/player-viz-* ×3 87mb each (dec 10).
14. 271 cron .md files vs 68 live jobs (projection/archive sediment;
    editing does nothing, misleads greps); 9 disabled crons; disabled
    cloudzy-box-audit hook; tally scans ×4 same mechanism.
15. registry residue: 36 vercel_project, 30 vercel.json in deploy_set,
    MANIFEST_CHANNELS still validates prod, budget payload sends
    vercel_project field, 17/62 manifest_version, 18 service-spec key
    shapes (drift), retention-pond-page + poop-structures no
    canonical_host, hardchats-relay no verify_urls, approve +
    queue-viewer missing from registry entirely.

**already fixed dec 18 evening (sweep findings, verified closed):**
driver prod default + refusal, new-project box-shaped births,
dash-refresh cron body, canonical deploy-hub/daily scripts deleted,
dash-refresh dated sediment archived, tunes-add-rebuild body/script
driver-only, hardchats canonical off vercel + kv shim retired in code,
tunes/blog/aohell canonical-shell live 200, ai-or-nah bundle.

## class D — unknown / needs oz or owning chat

- orchestration property: purpose/data unverified beyond title.
- hub bouncer/iop kv code: prod or rollback shape? (prod route goes to
  ec2 relay; source may be residue.)
- ec2 internals: units, node version, disk, hardchats-relay env —
  ssh unreachable tonight; one allowlisted session settles it.
- suno data.json.bak-* shipping in bundle or filtered?
- wiki.casuconsulto.click claimed by living-wiki-explorer and docs-site
  (collision or layering?); docs canonical 404s via preview-docs prefix.
- badge.js vendored nowhere: badge handled elsewhere or unadopted?
- living-wiki-explorer-build: live pipeline or sediment (newest nov 23)?
- queue retired (caddy) vs queue-viewer + queue-card cron alive: which?
- ownership per property: not guessed anywhere in this audit; owning
  chats coordinate migrations after oz sees this.

## migration wave plan

**wave 0 — tonight/tomorrow, independent of host:** fix file_server
perms (journal/essays/themes/game/wiki), docs prefix rewrite, daily 502
diagnosis; disarm wordspace hook deploy; delete deploy-hub copies;
archive scratch trees. none of this waits for ssr-host.

**wave 1 — explorer module #1** (building now): preview, parity, oz
eyeball, canonical flip his call; then pipeline brief update, db
canonical move, suno rebuild chain retirement (class C #4, #12).

**wave 2 — prove generality:** essays (S, source json, urls preserved)
or journal (S–M, search index move). spec says second property proves
the interface before it hardens. essays first on size; journal search
tests host data patterns essays doesn't. coordinate with owning chats.

**wave 3 — already-ssr wiring:** daily + hub cad-pems (deletes both
vendored kit copies + duplicated handler/renderer), rng, queue-viewer
(+ queue-card cron retirement). small, high subtraction.

**wave 4 — corpus trees:** lyrics, art-plates, music (kv→sqlite + auth),
living-wiki (host collision first), gigglebitch presets. each deletes a
pre-generated tree + shipped data.json.

**wave 5 — hard surfaces:** dashboard (host auth first), player seed →
runtime source + tunes-add-rebuild retirement, vercel-shim absorption
or split, irc/tcpdirect poll→push, tally scan parameterization,
theme/shared vendoring retirement as host owns themes.

independent of host, anytime: wave 0 items, stale-copy deletion,
registry residue cleanup, cron projection sediment, approve/queue
registry entries, ec2 ssh allowlist fix.

## proposed AGENTS.md / MEMORY.md changes (not edited here)

- AGENTS.md vercel-cli deploy entry + hub deploy-set entry: mark
  historical/superseded by driver + ssr-host spec (dec 18). currently
  they read as live instructions with a dec 18 correction paragraph on
  top; the body still teaches the old route.
- AGENTS.md programmatic-first entry: append dec 18 ssr doctrine
  (host + modules + mvc + extensionless) as its current form.
- MEMORY.md suno parity/explorer lines: stale at dec 2 per summary;
  reconcile after explorer flip.
- new practice home: `docs/current-practice.md` in this repo (compiled
  alongside this audit); AGENTS.md/MEMORY.md point at it instead of
  restating. oz decides if it becomes canonical.

## blockers

- ec2 ssh unreachable from vm (proxy banner timeout) and from cloudzy
  (sg allowlist): ec2-side verification capped at headers/registry.
- canonical 404s are live user-facing breakage; fix needs box perms
  change — outside this audit's read-only scope, flagged for parent/oz.
- ownership unknown per property by design; migrations coordinate with
  owning chats after oz sees this audit.
