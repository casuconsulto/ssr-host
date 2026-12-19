'use strict';
const { test } = require('node:test');
const assert = require('node:assert');
const http = require('http');
const { defineModule, route, page, createHost } = require('../host');

function get(handler, path, host) {
  return new Promise((resolve, reject) => {
    const server = http.createServer(handler);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      http.get({
        host: '127.0.0.1', port, path,
        headers: { host: host || 'localhost' },
      }, (res) => {
        let body = '';
        res.on('data', (c) => { body += c; });
        res.on('end', () => { server.close(); resolve({ status: res.statusCode, body, headers: res.headers }); });
      }).on('error', (e) => { server.close(); reject(e); });
    });
  });
}

const mod = defineModule({
  name: 't', hosts: ['localhost'], auth: 'public',
  routes: [
    route('/', async (ctx) => page(ctx, { title: 'hi', body: '<p>hi</p>' })),
    route('/tracks/:id', async (ctx) => page(ctx, {
      title: ctx.params.id, body: `<p>${ctx.params.id}</p>`,
    })),
    route('/boom', async () => { throw new Error('boom'); }),
  ],
});

test('extensionless and .html both serve', async () => {
  const h = createHost({ modules: [mod], preview: true, log: () => {} });
  assert.equal((await get(h, '/tracks/abc')).status, 200);
  assert.equal((await get(h, '/tracks/abc.html')).status, 200);
  assert.equal((await get(h, '/tracks/')).status, 404);
});

test('preview pill + noindex, prod has neither', async () => {
  const prev = await get(createHost({ modules: [mod], preview: true, log: () => {} }), '/');
  assert.match(prev.body, /under development/);
  assert.match(prev.body, /noindex/);
  const prod = await get(createHost({ modules: [mod], preview: false, log: () => {} }), '/');
  assert.doesNotMatch(prod.body, /under development/);
});

test('throwing route 500s, siblings keep serving', async () => {
  const h = createHost({ modules: [mod], preview: false, log: () => {} });
  assert.equal((await get(h, '/boom')).status, 500);
  assert.equal((await get(h, '/')).status, 200);
});
