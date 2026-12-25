import { cloudflare } from '@cloudflare/vite-plugin'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { cloudflareDistBridgePlugin } from '../../scripts/cloudflare-dist-bridge.mjs'
import { webCspPlugin } from '../../scripts/web-csp.mjs'

const e2eStatePath = process.env.E2E_STATE_PATH
const persistState = e2eStatePath ? { path: e2eStatePath } : true
const e2eAuth = process.env.E2E_AUTH === 'true'

// One dev server (:5173) runs both halves: Vite serves/HMRs the SPA while the
// Worker (src/worker) executes inside real workerd with the bindings from
// wrangler.jsonc — no proxy, no separate `wrangler dev`, same-origin /api.
export default defineConfig({
  clearScreen: false,
  // Only explicitly public Vite variables may cross into the renderer bundle.
  envPrefix: 'VITE_PUBLIC_',
  plugins: [
    react(),
    tailwindcss(),
    webCspPlugin(),
    cloudflare({
      persistState,
      types: { generate: false },
      config: e2eAuth
        ? (config) => ({
            ...config,
            worker: {
              ...config.worker,
              env: {
                ...config.worker.env,
                // E2E builds use test-only credentials without changing the
                // production wrangler.jsonc / cloudflare.config.ts secret boundary.
                APP_ENV: { type: 'text', value: 'development' },
                AUTH_DEV_GRANT: { type: 'text', value: 'true' },
                AUTH_DEV_PRIVATE_KEY: { type: 'secret' },
              },
            },
          })
        : undefined,
    }),
    cloudflareDistBridgePlugin('example_service'),
  ],
  server: {
    port: 5173,
    strictPort: true,
  },
})
