import { cpSync, existsSync, mkdirSync, rmSync } from 'node:fs'
import { resolve } from 'node:path'

/**
 * Mirrors `@cloudflare/vite-plugin` v2 build outputs (`.cloudflare/output/v1/workers/default`)
 * into `dist/<workerDir>` and `dist/client` so existing secret-scan, Tauri artifact check,
 * and `wrangler deploy --no-bundle --assets=dist/client` production pipelines remain unchanged.
 */
export function cloudflareDistBridgePlugin(workerDir) {
  let root = process.cwd()
  let isBuild = false

  return {
    name: 'cloudflare-dist-bridge',
    apply: 'build',
    configResolved(config) {
      root = config.root
      isBuild = config.command === 'build'
    },
    closeBundle() {
      if (!isBuild) return
      const v2WorkerRoot = resolve(root, '.cloudflare/output/v1/workers/default')
      const bundleSrc = resolve(v2WorkerRoot, 'bundle')
      const assetsSrc = resolve(v2WorkerRoot, 'assets')
      if (!existsSync(bundleSrc) || !existsSync(assetsSrc)) return

      const distRoot = resolve(root, 'dist')
      const workerDest = resolve(distRoot, workerDir)
      const clientDest = resolve(distRoot, 'client')

      rmSync(workerDest, { recursive: true, force: true })
      rmSync(clientDest, { recursive: true, force: true })
      mkdirSync(distRoot, { recursive: true })
      cpSync(bundleSrc, workerDest, { recursive: true })
      cpSync(assetsSrc, clientDest, { recursive: true })
    },
  }
}
