'use strict';
/**
 * scratch module — fault-isolation proof only. /boom always throws.
 * enabled only when SSR_ENABLE_SCRATCH=1 (preview verification);
 * otherwise it registers no hosts and the single-module fallback
 * must not pick it, so it exports an empty-host module the loader
 * still loads but routing never selects... except single-module
 * fallback counts modules, so server.js filters it out unless
 * enabled. see BUILD-RECORD.
 */
const { defineModule, route, page } = require('../../host');

module.exports = defineModule({
  name: 'scratch',
  hosts: ['scratch.invalid'],
  auth: 'public',
  routes: [
    route('/boom', async () => { throw new Error('scratch boom'); }),
    route('/scratch-ok', async (ctx) => page(ctx, {
      title: 'scratch ok', body: '<p>scratch module alive</p>',
    })),
  ],
});
