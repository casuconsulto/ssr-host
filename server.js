'use strict';
/**
 * server.js — ssr host entry point.
 * env: PORT (default 8032), HOST (default 127.0.0.1),
 *      SSR_PREVIEW=1 (under-development pill + noindex + no-store),
 *      SSR_MODULES_DIR (default ./modules),
 *      SSR_DEPLOY_TOKEN_FILE (default ./.deploy-token)
 */
const http = require('http');
const path = require('path');
const { loadModules, createHost } = require('./host');

const port = Number(process.env.PORT || 8032);
const bind = process.env.HOST || '127.0.0.1';
const preview = process.env.SSR_PREVIEW === '1';
const modulesDir = process.env.SSR_MODULES_DIR
  || path.join(__dirname, 'modules');
const log = (m) => console.log(`[ssr-host] ${m}`);

let modules = loadModules(modulesDir, log);
if (process.env.SSR_ENABLE_SCRATCH !== '1') {
  modules = modules.filter((m) => m.name !== 'scratch');
}
if (!modules.length) {
  console.error('[ssr-host] no modules loaded, refusing to start');
  process.exit(1);
}
const handler = createHost({
  modules,
  preview,
  log,
  deployTokenFile: process.env.SSR_DEPLOY_TOKEN_FILE
    || path.join(__dirname, '.deploy-token'),
});
http.createServer(handler).listen(port, bind, () => {
  log(`listening on ${bind}:${port} preview=${preview} `
    + `modules=${modules.map((m) => m.name).join(',')}`);
});
