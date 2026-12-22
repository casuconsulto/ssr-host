# history / design notes

the previous readme, relocated verbatim during the newcomer readme pass.
it carries dated status, rationale, and operational detail that the
current readme summarizes or omits. treat dates and status lines as
historical, not current.

---

# ssr-host

the generalized backend ssr service for casuconsulto properties
(oz, dec 18 2026): one node process, each property a module that
explains how to render itself. databases for all the things,
server-side rendering for all the things. spec: `spec.md`.
build record: `BUILD-RECORD.md`.

plain commonjs, zero dependencies, node >= 22.5 (node:sqlite).
built on ssr-kit: `kit/` is vendored ssr-kit lib (identical copies —
re-vendor when the kit changes, never edit `kit/` in place).

## shape

    server.js            entry: scan modules/, listen
    host.js              module-authoring verbs + host routing
    kit/                 vendored ssr-kit (router/html/fetch/badge)
    modules/<name>/
      module.js          controller: thin, routes wiring verbs to lib
      lib/               model: queries, data shaping, domain logic
      templates/         view: dumb, data in html out
      assets/            css/js/images, served at /assets/
      data/              module-owned db/files (never in sync sets)

## adding a module (~20 lines)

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

drop the folder in `modules/`, restart. verbs: `defineModule`,
`route` (per-route cache policy), `page` (kit shell + preview pill +
noindex), `json`, `notFound`, `redirect`, `esc`. ctx carries
`params`, `query`, `identity`, `theme`, `preview`, `log`.
if a module author has to write boilerplate the host could have
eaten, the host is missing a verb — add the verb.

rules: modules own their data; html on arrival, js only enhances;
extensionless urls canonical, `.html` keeps working; a module that
throws (load or request) never takes siblings down.

## run

    PORT=8032 SSR_PREVIEW=1 node server.js
    node --test 'tests/*.test.js'

env: `PORT`, `HOST`, `SSR_PREVIEW=1` (pill + noindex + no-store),
`SSR_MODULES_DIR`, `SSR_ENABLE_SCRATCH=1` (fault-isolation proof
module), `EXPLORER_DB` (explorer module db path override).

## deploy

driver service channel, manifest in deploy-budget registry
(`ssr-host` entry): ec2 :8032 behind caddy
`ssr-host.preview.casuconsulto.click`, token verified live.
preview only until oz flips canonical — see BUILD-RECORD.md.
