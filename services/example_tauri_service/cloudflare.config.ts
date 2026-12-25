import type { CloudflareConfig } from '@cloudflare/vite-plugin'

// Mirrors services/example_tauri_service/wrangler.jsonc for @cloudflare/vite-plugin v2.
// Keep bindings, vars, and required secrets in sync with wrangler.jsonc.
export default {
  worker: {
    name: 'example-tauri-service',
    entrypoint: './src/worker/index.ts',
    compatibilityDate: '2026-12-17',
    observability: { enabled: true },
    assets: {
      notFoundHandling: 'single-page-application',
      runWorkerFirst: ['/api/*'],
    },
    env: {
      DB: {
        type: 'd1',
        name: 'example_tauri_service',
        id: '00000000-0000-0000-0000-000000000000',
      },
      ADMIN: { type: 'worker', worker: 'admin' },
      NOTIFIER: { type: 'worker', worker: 'notifier' },
      ADMIN_TO_EXAMPLE_TAURI_SERVICE_KEY: { type: 'secret' },
      DOMAIN_TO_ADMIN_KEY: { type: 'secret' },
      DOMAIN_TO_NOTIFIER_KEY: { type: 'secret' },
      JWT_PUBLIC_KEY: { type: 'secret' },
      APP_ENV: { type: 'text', value: 'production' },
      DOMAIN_NOTIFICATION_TO: { type: 'text', value: '' },
      AUTH_DEV_GRANT: { type: 'text', value: 'false' },
    },
  },
} satisfies CloudflareConfig
