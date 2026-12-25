# example_service — サービス固有エージェント指示

ルート [`AGENTS.md`](../../AGENTS.md) を継承し、`@app/example_service`（Web-only ドメインサービス雛形）固有の境界を定義する。

## 役割とスコープ

`example_service` は **Web-only 業務ドメインサービスのコピー元雛形**（React SPA + Hono API + 専用 D1）であり、`item` ドメインを題材に標準パターンを実装している。
- 1 Worker で SPA と Hono API を同一オリジン配信（same-origin fetch + dev login fallback 用の限定 `sessionStorage`）。
- Tauri ネイティブシェルが不要な新サービスは `.agents/skills/new-service/SKILL.md` からこのディレクトリをコピーする（ネイティブ対応が必要な場合は `services/example_tauri_service` を使う）。
- この雛形自体は本番 deploy 対象外。コピー先サービスを本番 deploy 可能（`deployable: true`）にする前に、domain audience と `sid` 失効照合を実装した `src/worker/production-auth.ts` と `test/production-auth.test.ts` を追加する（未実装時は `require-production-domain-auth.mjs` が fail close する）。

## 主要ファイルと責務

| パス | 責務 |
|---|---|
| `src/worker/index.ts` | Hono RPC ルートチェーン、認証・live session 照合、item API、組織同期受信、health |
| `src/worker/db/schema.ts` | item と同期済み organization の Drizzle D1 スキーマ |
| `src/web/main.tsx` / `App.tsx` | SPA エントリと代表画面 |
| `src/web/client.ts` | `hc<AppType>` 型付き RPC クライアント |
| `src/web/platform/transport.ts` / `auth/session.ts` | 同一オリジン fetch と限定 `sessionStorage` セッション |
| `migrations/` / `wrangler.jsonc` | D1 マイグレーション履歴と Worker バインディング定義 |
| `test/` / `e2e/` | 契約・権限・テナント分離・結合テストと Playwright E2E |

## 非交渉の境界

- **テナント分離**: 全クエリは検証済み JWT の `org` クレームから得た `organization_id` でスコープする。body / query / path の組織 ID を認可に使わず、他テナントの存在も推測させない応答にする。
- **契約と RPC**: API 契約は `packages/contracts/src/example_service.ts` の Zod が単一ソース。Hono のメソッドチェーンを維持して `AppType` を公開し、CORS や別 API origin は追加しない。
- **組織同期 lease と live 認証**: `organizations` テーブルは `admin` からの同期コピーであり、独自更新しない。`synced_at` から 2 時間超過または不完全な行は `not_synced` (503) で fail close する。本番保護 API は `tenantAuth` → `requireLiveDomainSession` → `requireActiveOrg` で `admin` の有効セッションを毎リクエスト照合する。
- **鍵と内部通知**: JWT 検証は `JWT_PUBLIC_KEY` のみ（`JWT_PRIVATE_KEY` は保持しない。`AUTH_DEV_PRIVATE_KEY` / `AUTH_DEV_GRANT` はローカル専用）。`admin` からの同期は `ADMIN_TO_EXAMPLE_SERVICE_KEY`、`notifier` への通知は `@app/shared` 経由で `x-internal-caller=domain` + `DOMAIN_TO_NOTIFIER_KEY` を使う。
- **Web-only 純粋性**: `src-tauri`、`@tauri-apps/*` 依存、`tauri` 関連 script を一切持ち込まない。UI スタイルは `@app/ui` のセマンティックトークンのみを使う。

## コマンド

```sh
make dev/example_service                           # 単体起動 (:5173, strictPort)
make dev/all                                       # admin との binding 連携込みで起動
pnpm --filter @app/example_service test            # Worker / integration (4指標すべて 80% 以上)
pnpm --filter @app/example_service test:web        # React / jsdom (4指標すべて 60% 以上)
pnpm --filter @app/example_service test:all        # Worker + Web 両方実行
pnpm --filter @app/example_service e2e             # Playwright E2E
pnpm --filter @app/example_service typecheck       # wrangler types + tsc
pnpm --filter @app/example_service db:generate     # Drizzle migration 生成
pnpm --filter @app/example_service db:migrate:local # ローカル D1 適用
```

## 変更別の必須テスト

- **ルート追加・変更**: `test/permissions.test.ts` の全ロール・組織・未認証・未知パス表を更新。
- **データ読み書き**: `test/tenant-isolation.test.ts` で 3 テナント同時投入・偽装入力・越境 read/write 拒否を検証。
- **Zod 契約変更**: `test/item.contract.test.ts` で境界値と unknown key の扱いを検証。
- **Worker 結合 / 時刻境界**: `test/items.integration.test.ts`（D1・通知成功/失敗）および `test/*.time.test.ts`（時刻引数注入）を更新。
- **UI / セッション変更**: `src/web/App.test.tsx`・`client.test.ts`・`platform/transport.test.ts`・`auth/session.test.ts` を先に Red にしてから実装し、`test:web` と `e2e`（`@e2e-covers` 対応維持）を通す。

## 完了条件と同期対象ドキュメント

対象テスト、`typecheck`、必要な `e2e`、`pnpm run test:traceability`、およびルートの **`pnpm check`** をすべて緑にする。雛形の構成や契約を変えた場合は `example_tauri_service` との整合、`CODEMAP.md`、関連 how-to を確認・更新する。
