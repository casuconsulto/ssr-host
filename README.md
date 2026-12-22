# ssr-host

a small server-side-rendering host for the casuconsulto.click
family of personal sites: one Node.js process serves several
sites ("properties"), each implemented as a module folder that
explains how to render itself. instead of every site re-solving
routing, caching, theming, and deployment separately — or
pre-generating thousands of static pages — modules query their
own database at request time and return finished html. javascript
in the browser only enhances; pages work without it.

plain CommonJS, zero dependencies. requires Node ≥ 22.5 (it uses
the built-in `node:sqlite`).

## how it works

the host scans `modules/` at boot and routes requests to modules
by hostname. a module is a folder:

```
modules/<name>/
  module.js    controller: routes wiring host verbs to lib code
  lib/         model: queries, data shaping, domain logic
  templates/   view: functions, data in → html out
  assets/      css/js/images, served at /assets/
  data/        module-owned database/files
```

adding a site is dropping in a folder and restarting:

```js
const { defineModule, route, page, esc } = require('../../host');
const q = require('./lib/queries');
const { homeBody } = require('./templates/home');

module.exports = defineModule({
  name: 'thing',
  hosts: ['thing.casuconsulto.click'],
  auth: 'public',
  routes: [
    route('/', async (ctx) => page(ctx, { title: 'thing', body: homeBody(q.all()) })),
  ],
});
```

host verbs: `defineModule`, `route` (with per-route cache policy),
`page` (shared page shell), `json`, `notFound`, `redirect`, `esc`.
the request context (`ctx`) carries `params`, `query`, `identity`,
`theme`, `preview`, and `log`. rules the host enforces: modules
own their data; extensionless urls are canonical (`.html` still
works); a module that throws, at load or per-request, never takes
its siblings down.

current modules:

- `modules/explorer/` — a server-rendered explorer for a music
  catalog (tracks, lyrics, videos) backed by sqlite; the first
  real module and the reference example
- `modules/scratch/` — a deliberate fault-isolation proof module
  whose route throws; only loaded with `SSR_ENABLE_SCRATCH=1`

## structure

- `server.js` — entry point: scan `modules/`, listen
- `host.js` — module-authoring verbs + host routing
- `kit/` — vendored copy of ssr-kit, a sibling library
  (router/html/fetch/badge helpers). identical copies: re-vendor
  when the kit changes, never edit `kit/` in place
- `scripts/import-data.js` — one-off data import for the explorer
- `tests/` — host tests
- `spec.md` — design spec; `BUILD-RECORD.md` — build/proof record

## run / test

```bash
node server.js                    # http://127.0.0.1:8032
PORT=8032 SSR_PREVIEW=1 node server.js
node --test 'tests/*.test.js'     # or: npm test
```

environment: `PORT` (default 8032), `HOST` (default `127.0.0.1`),
`SSR_PREVIEW=1` (preview mode: under-development pill, noindex,
no-store caching), `SSR_MODULES_DIR` (default `./modules`),
`SSR_ENABLE_SCRATCH=1`, `EXPLORER_DB` (explorer database path
override), `SSR_DEPLOY_TOKEN_FILE`.

## status

preview-only: deployed behind a reverse proxy at a staging host
(`ssr-host.preview.casuconsulto.click`) via the shared
deployment driver; no canonical production site points at it yet.
[docs/history.md](docs/history.md) holds the previous readme;
`spec.md` and `BUILD-RECORD.md` carry the design rationale.
