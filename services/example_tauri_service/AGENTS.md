# example_tauri_service — サービス固有エージェント指示

ルート [`AGENTS.md`](../../AGENTS.md) を継承し、`@app/example_tauri_service`（Web + Tauri ドメインサービス雛形）固有の境界を定義する。

## 役割とスコープ

`example_tauri_service` は **Web + Tauri（Desktop / iOS / Android）対応ドメインサービスのコピー元雛形**（React SPA + Hono API + 専用 D1 + Rust ネイティブシェル）である。
- Web 配信時は同一オリジン Worker として動作し、Tauri 実行時は同一 React SPA が Rust IPC ブリッジ（`api_request`）経由で固定 API origin と通信する。
- Web-only サービスを作る場合はこのディレクトリではなく `services/example_service` をコピーする（`.agents/skills/new-service/SKILL.md`）。
- この雛形自体は本番 deploy 対象外。コピー先サービスを `deployable: true` にする前に `src/worker/production-auth.ts` と `test/production-auth.test.ts` を実装する。

## 主要ファイルと責務

| パス | 責務 |
|---|---|
| `src/worker/` | Hono RPC ルートチェーン、認証・live session 照合、item API、組織同期受信、Drizzle D1 スキーマ |
| `src/web/` | React SPA、`hc<AppType>` クライアント、Web fetch / Tauri IPC トランスポート切替、セッション管理 |
| `src-tauri/` | Rust シェル、build-time 固定 API origin、`api_request` allowlist、ナビゲーションガード、OS 別設定 |
| `tauri-boundary.json` | レビュー済み `releaseOrigin` と Web fallback storage 例外の厳密マニフェスト |
| `vite.tauri.config.ts` | Worker バンドルと分離された Tauri 用静的フロントエンドビルド設定 |
| `test/` / `e2e/` | Worker 契約・権限・テナント分離・結合テストと Playwright E2E |

## 非交渉の境界

- **テナント分離・契約・同期 lease**:
  - 全クエリは JWT の `org` クレームで `organization_id` スコープし、API 契約は `packages/contracts/src/example_service.ts` の Zod を共有単一ソースとする（契約の手書き複製や CORS 追加は禁止）。
  - `organizations` は `admin` からの同期コピー（2 時間 lease 超過時は 503 fail close）。本番保護 API は `tenantAuth` → `requireLiveDomainSession` → `requireActiveOrg` を通す。
  - JWT 検証は `JWT_PUBLIC_KEY` のみ（`JWT_PRIVATE_KEY` 保持禁止、`AUTH_DEV_*` はローカル専用）。内部認証は `ADMIN_TO_EXAMPLE_TAURI_SERVICE_KEY` と `DOMAIN_TO_NOTIFIER_KEY`（`x-internal-caller=domain`）を分離する。
- **Tauri ネイティブセキュリティ境界**:
  - Tauri からの通信は Rust の `api_request` コマンドのみに限定し、`/api/` パス・`GET/POST/PATCH/DELETE`・`authorization`/`content-type` ヘッダ以外を拒否する。外部 origin・redirect・`set-cookie` を WebView 側へ渡さない。
  - Release origin はビルド時環境変数 `TAURI_EXAMPLE_TAURI_SERVICE_API_ORIGIN` で固定し、HTTPS 以外を拒否する（ランタイム設定 UI や任意の `VITE_*` origin は禁止）。
  - Tauri 実行時は access token と organization ID を **メモリのみ** に保持し、再起動時の自動復元やネイティブ永続化を行わない（Web の限定 `sessionStorage` 例外は `tauri-boundary.json` の exact 定義のみで管理し、コピー時は全項目を新サービス向けに更新・レビューする）。

## コマンド

```sh
make dev/example_tauri_service                              # Web 単体起動 (:5175, strictPort)
make dev/example_tauri_service/tauri                        # Tauri desktop 起動（上記 Web と同時起動不可）
make build/example_tauri_service/tauri                      # Tauri 静的バンドル生成 (dist/tauri)
pnpm --filter @app/example_tauri_service test               # Worker / integration (4指標すべて 80% 以上)
pnpm --filter @app/example_tauri_service test:web           # React / jsdom (4指標すべて 60% 以上)
pnpm --filter @app/example_tauri_service test:all           # Worker + Web 両方実行
pnpm --filter @app/example_tauri_service e2e                # Playwright E2E
pnpm --filter @app/example_tauri_service typecheck          # wrangler types + tsc
cargo test --manifest-path services/example_tauri_service/src-tauri/Cargo.toml
node scripts/check-native-release.mjs example_tauri_service # unsigned release 境界検査
```

## 変更別の必須テスト

- **Worker / API / DB**: `permissions.test.ts`、`tenant-isolation.test.ts`、`item.contract.test.ts`、`items.integration.test.ts`、時刻注入 `*.time.test.ts` を更新。
- **UI / トランスポート / Tauri ブリッジ**: `src/web/App.test.tsx`、`client.test.ts`、`platform/transport.test.ts`、`auth/session.test.ts`、および Rust 側 `origin.rs` / `api.rs` の単体テストで Web fallback・native memory session・allowlist・Cookie 除去を先に Red にしてから実装する。
- **E2E Traceability**: `e2e/smoke.spec.ts` の `@e2e-covers` 対応を維持する。

## 完了条件と同期対象ドキュメント

対象テスト（TS + Rust）、`typecheck`、必要な `e2e`、`pnpm run test:traceability`、およびルートの **`pnpm check`** をすべて緑にする。Tauri 境界や手順を変更した場合は `docs/howto/tauri-example-service.md` と `CODEMAP.md` を同時更新する。
