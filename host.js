'use strict';
/**
 * host.js — the ssr host + module-authoring verbs.
 *
 * built on ssr-kit (kit/ is vendored ssr-kit lib, identical copies —
 * re-vendor when the kit changes, never edit kit/ in place).
 * the kit speaks router/shell/escape; this file adds the host layer:
 * one node process, modules are folders scanned at boot, each module
 * is mvc — templates/ view, lib/ model, module.js controller.
 *
 * module authoring target (~20 lines, oz dec 18 2026 — helper library
 * absorbs the boilerplate, speaks in verbs):
 *
 *   const { defineModule, route, page, esc } = require('../../host');
 *   module.exports = defineModule({
 *     name: 'explorer',
 *     hosts: ['suno.casuconsulto.click'],
 *     auth: 'public',
 *     routes: [ route('/', async (ctx) => page(ctx, { title, body })) ],
 *   });
 *
 * if a module author has to write boilerplate this file could have
 * eaten, this file is missing a verb — add the verb.
 */
const fs = require('fs');
const path = require('path');
const kitRouter = require('./kit/router');
const kitHtml = require('./kit/html');
const kitBadge = require('./kit/badge');

const esc = kitHtml.escapeHtml;

/** route(pattern, handler, opts?) — one route in a module table.
 *  opts: { cache: {sMaxAge, swr} | false } per-route cache policy. */
function route(pattern, handler, opts) {
  return { pattern, handler, opts: opts || {} };
}

/** defineModule({...}) — validate + normalize a module manifest. */
function defineModule(def) {
  if (!def || !def.name) throw new Error('defineModule: name required');
  if (!Array.isArray(def.routes) || !def.routes.length) {
    throw new Error(`defineModule(${def.name}): routes required`);
  }
  return {
    name: def.name,
    hosts: def.hosts || [],
    auth: def.auth || 'public',
    assetsDir: def.assetsDir || null, // absolute path, served at /assets/
    routes: def.routes,
  };
}

/**
 * page(ctx, {title, body, ...}) — full html document through the kit
 * shell. preview builds get the under-development pill + noindex.
 * returns a {status, body, headers} the kit router sends.
 */
function page(ctx, opts) {
  const o = opts || {};
  let html = kitHtml.pageShell({
    title: o.title || '',
    description: o.description,
    url: o.url,
    siteName: o.siteName,
    ogImage: o.ogImage,
    alternates: o.alternates,
    headExtra: (ctx.preview
      ? '<meta name="robots" content="noindex, nofollow" />\n' : '')
      + (o.headExtra || ''),
    body: o.body || '',
  });
  if (ctx.preview) html = kitBadge.injectBadge(html);
  const cache = o.cache === false || ctx.preview
    ? 'no-store'
    : kitRouter.cacheHeaders(o.sMaxAge, o.swr);
  return {
    status: o.status || 200,
    body: html,
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': cache },
  };
}

/** json(ctx, data, opts?) — dumb-client data endpoint answer. */
function json(ctx, data, opts) {
  const o = opts || {};
  return {
    status: o.status || 200,
    body: JSON.stringify(data),
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': o.cache === false || ctx.preview
        ? 'no-store' : kitRouter.cacheHeaders(o.sMaxAge, o.swr),
    },
  };
}

/** notFound(ctx, what?) — honest 404 page, never cached. */
function notFound(ctx, what) {
  return page(ctx, {
    title: 'not found',
    status: 404,
    cache: false,
    body: `<div class="wrap"><h1>not found</h1>`
      + `<p>${esc(what || 'that page')} does not exist here.</p>`
      + `<p><a href="/">back to the front page</a></p></div>`,
  });
}

/** redirect(ctx, location, status?) — 307 default, kit semantics. */
function redirect(ctx, location, status) {
  return {
    status: status || 307,
    body: '',
    headers: { location, 'cache-control': 'no-store' },
  };
}

const MIME = {
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.woff2': 'font/woff2',
};

/** serve a file from a module assets dir; null when absent/unsafe. */
function assetResponse(assetsDir, relPath) {
  const clean = path.normalize(relPath).replace(/^(\.\.[/\\])+/, '');
  const file = path.join(assetsDir, clean);
  if (!file.startsWith(assetsDir)) return null;
  let stat;
  try { stat = fs.statSync(file); } catch (e) { return null; }
  if (!stat.isFile()) return null;
  return {
    status: 200,
    body: fs.readFileSync(file),
    headers: {
      'content-type': MIME[path.extname(file).toLowerCase()]
        || 'application/octet-stream',
      'cache-control': 'public, max-age=3600',
    },
  };
}

/**
 * loadModules(dir) — scan modules/ folders at boot. a module that
 * throws while loading is logged and skipped; siblings still serve
 * (fault isolation starts at load, not just per-request).
 */
function loadModules(dir, log) {
  const modules = [];
  for (const name of fs.readdirSync(dir).sort()) {
    const modDir = path.join(dir, name);
    const entry = path.join(modDir, 'module.js');
    if (!fs.existsSync(entry)) continue;
    try {
      const mod = require(entry);
      mod.dir = modDir;
      if (!mod.assetsDir && fs.existsSync(path.join(modDir, 'assets'))) {
        mod.assetsDir = path.join(modDir, 'assets');
      }
      modules.push(mod);
      log(`module loaded: ${mod.name} (${mod.routes.length} routes)`);
    } catch (err) {
      log(`module FAILED to load, skipped: ${name}: ${err && err.message}`);
    }
  }
  return modules;
}

/**
 * createHost({modules, preview, log}) — (req, res) handler.
 * routing: module by Host header; single-module hosts fall back to
 * that module (preview convenience, logged in BUILD-RECORD).
 * .html suffix is stripped before matching (extensionless canonical,
 * .html keeps working — oz dec 18 2026); trailing slash normalized.
 * every module handler runs inside the kit router's error isolation,
 * plus a host-level catch so one module cannot take siblings down.
 */
function createHost(opts) {
  const o = opts || {};
  const modules = o.modules || [];
  const preview = !!o.preview;
  const log = o.log || ((m) => console.log(`[ssr-host] ${m}`));

  const routers = new Map();
  for (const mod of modules) {
    const table = {};
    for (const r of mod.routes) {
      table[r.pattern] = async (ctx) => {
        ctx.module = mod;
        ctx.preview = preview;
        ctx.identity = ctx.identity || null; // auth lands with gated modules
        ctx.theme = ctx.theme || 'dark';
        ctx.log = log;
        const out = await r.handler(ctx);
        if (out && typeof out === 'object' && r.opts.cache === false
            && out.headers) {
          out.headers['cache-control'] = 'no-store';
        }
        return out;
      };
    }
    routers.set(mod, kitRouter.createRouter(table, {
      notFoundBody: 'not found\n',
    }));
  }

  function pickModule(hostname) {
    for (const mod of modules) {
      if (mod.hosts.includes(hostname)) return mod;
    }
    if (modules.length === 1) return modules[0];
    return null;
  }

  return async function host(req, res) {
    const started = Date.now();
    const hostname = String(req.headers.host || '').split(':')[0].toLowerCase();
    const { pathname, query } = kitRouter.parseUrl(req);
    const mod = pickModule(hostname);
    res.on('finish', () => {
      log(`${req.method} ${hostname}${pathname} -> ${res.statusCode} `
        + `${Date.now() - started}ms${mod ? ` [${mod.name}]` : ''}`);
    });
    try {
      if (!mod) {
        return kitRouter.send(res, 404, 'no module for this host\n', {
          'content-type': 'text/plain; charset=utf-8',
          'cache-control': 'no-store',
        });
      }
      // deploy token proof (driver contract): served from remote_dir
      if (pathname === '/.deploy-token' && o.deployTokenFile) {
        try {
          const body = fs.readFileSync(o.deployTokenFile);
          return kitRouter.send(res, 200, body, {
            'content-type': 'text/plain; charset=utf-8',
            'cache-control': 'no-store',
          });
        } catch (e) { /* fall through to module routing */ }
      }
      if (pathname.startsWith('/assets/') && mod.assetsDir) {
        const out = assetResponse(mod.assetsDir, pathname.slice(8));
        if (out) return kitRouter.send(res, out.status, out.body, out.headers);
        return kitRouter.send(res, 404, 'asset not found\n', {
          'content-type': 'text/plain; charset=utf-8',
          'cache-control': 'no-store',
        });
      }
      // extensionless canonical: strip .html + trailing slash for matching
      let p = pathname;
      if (p.length > 1 && p.endsWith('/')) p = p.slice(0, -1);
      if (p.endsWith('.html')) p = p.slice(0, -5) || '/';
      req.url = p + (req.url.includes('?')
        ? req.url.slice(req.url.indexOf('?')) : '');
      await routers.get(mod)(req, res);
    } catch (err) {
      log(`host error ${hostname}${pathname}: ${err && err.stack || err}`);
      if (!res.writableEnded) {
        kitRouter.send(res, 500,
          'something broke rendering this page. the data endpoints still work.\n',
          { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' });
      }
    }
  };
}

module.exports = {
  defineModule, route, page, json, notFound, redirect, esc,
  loadModules, createHost,
  kit: { router: kitRouter, html: kitHtml, badge: kitBadge },
};
