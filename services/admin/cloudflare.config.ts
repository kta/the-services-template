import type { CloudflareConfig } from '@cloudflare/vite-plugin'

// Mirrors services/admin/wrangler.jsonc for @cloudflare/vite-plugin v2.
// Keep bindings, vars, and required secrets in sync with wrangler.jsonc.
export default {
  worker: {
    name: 'admin',
    entrypoint: './src/worker/index.ts',
    compatibilityDate: '2026-12-17',
    observability: { enabled: true },
    assets: {
      notFoundHandling: 'single-page-application',
      runWorkerFirst: ['/api/*'],
    },
    triggers: [{ type: 'scheduled', schedule: '0 * * * *' }],
    env: {
      DB: {
        type: 'd1',
        name: 'admin',
        id: '00000000-0000-0000-0000-000000000000',
      },
      NOTIFIER: { type: 'worker', worker: 'notifier' },
      DOMAIN_TO_ADMIN_KEY: { type: 'secret' },
      ADMIN_TO_NOTIFIER_KEY: { type: 'secret' },
      JWT_PRIVATE_KEY: { type: 'secret' },
      JWT_PUBLIC_KEY: { type: 'secret' },
      AUTH_PEPPER: { type: 'secret' },
      APP_ENV: { type: 'text', value: 'production' },
      OPS_ALERT_EMAIL: { type: 'text', value: '' },
      INVITE_BASE_URL: { type: 'text', value: '' },
      AUTH_DEV_GRANT: { type: 'text', value: 'false' },
      ADMIN_DOMAIN_IDENTITIES: { type: 'text', value: '[]' },
    },
  },
} satisfies CloudflareConfig
