// Explicit opt-in only. This publishes public pages and opens an external tunnel.
// Never use this config for per-change verification.
import { defineConfig } from 'vitest/config';
import e2e from '../../vitest.e2e.config.js';

export default defineConfig({
  ...e2e,
  test: {
    ...e2e.test,
    name: 'LIVE publishes public Telegraph pages and opens a Cloudflare tunnel',
    include: ['tests/e2e/telegraph-publish.test.ts', 'tests/e2e/tunnel-private-view.test.ts'],
    provide: { publishPublicPagesAndOpenTunnel: true },
  },
});
