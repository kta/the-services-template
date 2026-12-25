# AGENTS.md

AI コーディングエージェント（Claude Code / Codex / Cursor / GitHub Copilot / Antigravity / Gemini CLI 等）向けの**単一ソース指示書**。
- `CLAUDE.md` は同階層の `AGENTS.md` への**シンボリックリンク**、`.github/copilot-instructions.md` はこのファイルへのポインタ。
- ルート共通規約はこのファイルが正。`services/<name>/` 配下で作業するときは、その階層の `services/<name>/AGENTS.md` を追加適用する。
- 詳細規約は末尾の「タスク別ロードガイド」から**必要なときだけ**読む（Progressive Disclosure）。人間向けの入口は [`README.md`](./README.md)、全体構造は [`CODEMAP.md`](./CODEMAP.md)。
- **文書にバージョン番号をハードコードしない**。ツールや依存のバージョンは `mise.toml`、`package.json`、`pnpm-workspace.yaml`、`rust-toolchain.toml`、`infra/terraform/cloudflare/versions.tf` を単一ソースとする。

## プロジェクト概要

Cloudflare 無料枠だけで本番運用できる TypeScript SDD/TDD モノレポテンプレート。
- **1 サービス = 1 Worker**: React SPA と Hono API を同一オリジンで配信し、ドメインごとに専用 D1（SQLite）を所有する（CORS 不要）。
- **単一ソース設計**: API 契約・型は **Zod**（`packages/contracts`）+ **Hono RPC**（`AppType`）、UI トークンは **`packages/ui/src/theme.css`**、サービス一覧と種別は **`service-catalog.json`**。
- **無料枠完結**: Workers Paid 専用機能は使わない。非同期通知は `notifier` への service binding 同期送信 + KV 冪等キー + 再検知 Cron / UI フォールバックで実装する（Queues は無料枠でも利用可能だが、部品を増やさない設計判断として不採用）。
- **2 種類のサービス雛形**: 新サービス追加時はコピー前に必ず **Web only**（推奨：`services/example_service`）または **Web + Tauri**（`services/example_tauri_service`）を選択する。

## セットアップと日常コマンド

- **ツールチェーン導入**: `mise install`（`mise.toml` と `rust-toolchain.toml` の定義に従う）。
- **初期セットアップ**: `make init` — 依存 install、validated catalog と各 `.dev.vars.example` からの `.dev.vars` 自動生成（admin の local RSA 鍵ペアを全 domain へ配布）、型生成、ローカル D1 migration、seed を一括実行する。固定 service list の二重管理・手動の秘密鍵コピー・symlink・部分鍵ペアは禁止。
- **ローカル開発**: `make dev/<service>`（単体）/ `make dev/notifier` / `make dev/all`（`Makefile` の `DEV_ALL_SERVICES` に登録した SPA+API サービスを併走。`@cloudflare/vite-plugin` により実 workerd 上で service binding もプロセス間解決される）。
- **DB マイグレーション**: スキーマ編集 → `pnpm --filter <pkg> db:generate` → `pnpm --filter <pkg> db:migrate:local`。
- **Worker 型生成**: バインディングや `wrangler.jsonc` 変更後は `pnpm -r cf-typegen`。
- **コマンド一覧**: `make help`。

## 完了の定義（Definition of Done）

実装・修正後は **`pnpm check`**（= `make check`）を必ず緑にする。

| ゲート | 実行内容 |
|---|---|
| `pnpm run lint` | Biome format/lint + `check-tauri-boundary.mjs` |
| `pnpm run deps:check` | Knip による未使用・未宣言・誤分類依存の監査 |
| `pnpm run infra:check` | Terraform fmt / backend-less init / validate |
| `pnpm run typecheck` | `wrangler types` + 全 package の `tsc --noEmit` |
| `pnpm run test` | agent-compat + boundary / deploy-boundary / make-boundary / dev-vars + 全 package の Worker/Web 単体・結合テスト（coverage 閾値強制）+ E2E traceability |

- React を持つサービスは `test`（Worker）、`test:web`（jsdom）、`test:all`（両方）を持つ。単一テスト絞り込みは `pnpm --filter <pkg> exec vitest run -t "<name>"`（Web 側は `--config vitest.web.config.ts` を追加）。
- Playwright E2E は `pnpm --filter <pkg> e2e`。CI では手動トリガ（`workflow_dispatch`）専用のため、UI やルーティングを変えたらローカルで実行する。
- **品質ゲートの階層**: `lefthook.yml`（pre-commit: Biome 自動修正 + combined test / commit-msg: commitlint / pre-push: Biome + Knip + typecheck + combined test）で早期検出し、GitHub Actions `CI / verify` を迂回不能な最終ゲートとする。`--no-verify` や `LEFTHOOK=0` の常用は禁止。

## 絶対ルール（全タスク非交渉）

1. **Spec-Driven Development (SDD)**: 挙動が変わる変更は spec 先行（`docs/spec-workflow/SPEC_WORKFLOW.md`）。バグ修正・文言修正・内部リファクタは免除。不明点は推測で埋めず `[要確認: ...]` を残して解消まで実装を止める。
2. **Test-Driven Development (TDD)**: Worker / API / React Web / 共有 UI のすべてで **Red → Green → Refactor** を守る。
   - Coverage 下限（lines / statements / functions / branches 全指標）: **Backend 80% 以上**、**Frontend 60% 以上**。閾値引き下げや安易な除外は禁止。
   - E2E Traceability: Approved `specs/**/spec.md` の全 `UC-*` / `AC-*` がちょうど 1 本の Playwright テストに `@e2e-covers` で紐づくこと（`pnpm run test:traceability`）。
3. **型と契約の単一ソース**: API 契約は `packages/contracts/src/<service>.ts` の **Zod** のみ。手書き DTO・`any` 禁止（`unknown` + Zod で検証）。バックエンドはインライン `zValidator`、フロントエンドは `hc<AppType>`（type-only import）。
4. **Hono RPC**: ルート定義はメソッドチェーンを維持して `export type AppType = typeof routes` を公開する。同一オリジン配信のため CORS は追加しない。
5. **デザイントークン強制**: 色・タイポグラフィ・角丸は `packages/ui/src/theme.css` のセマンティックトークンのみ。**Tailwind デフォルト色（`bg-blue-500` 等）や任意値（`p-[13px]`・`text-[#hex]`）は禁止**。新規画面・大幅な見た目変更はコードを書く前に `docs/frontend/DESIGN_RULE.md` のパス 1（トークン計画）を作成し、`design-select` スキルで 2〜3 案をブラウザ提示して選択を得る。
6. **テナント分離**: すべての業務 DB クエリは JWT の `org` クレームから得た `organization_id` でスコープする。リクエスト body / query / path の組織 ID を認可根拠にしない。
7. **Drizzle + D1**: 外部キー制約（FK）は宣言しない。ID はアプリ層で生成（`crypto.randomUUID()`）、複数更新の原子性は `db.batch()` で担保する。マイグレーション出力先は `./migrations` に統一する。
8. **サービス分離と組織同期**: 1 サービス = 1 Worker + 1 D1。**cross-D1 JOIN 禁止**。admin が組織と認証の唯一の源泉となり、service binding で各ドメインへ upsert + hourly Cron で照合する（同期 lease は 2 時間、期限切れ時は fail closed）。本番ドメインの保護 API は `tenantAuth` → `requireLiveDomainSession` → `requireActiveOrg` の順で admin の live session を毎リクエスト照合する。
9. **無料枠と内部認証**: 内部 API は service binding + caller 固有ヘッダ（`x-internal-key` / `x-internal-caller`）で呼び、鍵は 32 bytes 以上で通信方向ごとに分離する。Cron は UTC で記述し、JST の意図をコメントに残す。
10. **人間の事前承認が必要な変更**: ①新サービス追加 ②DB スキーマ変更 ③依存ライブラリの追加・置換 ④アーキテクチャ変更・仕様外機能・横断リファクタ ⑤認証・通知・service binding 境界の変更は、必ず事前に計画を提示して人間の承認を得る。
11. **Secrets と本番デプロイ境界**: secrets をコード・Terraform state・`wrangler.jsonc` の `vars` に置かない。ローカルは `.dev.vars`（gitignore 対象）のみ。本番デプロイ・remote migration・secret 反映は保護された `main` ブランチ上の GitHub Actions `production` environment workflow（required reviewer 付き）からのみ実行する。`scripts/put-production-secret.mjs` は検証専用であり、ローカルに本番 deploy / secret write の入口を作らない。`example_service` と `example_tauri_service` は雛形のため本番デプロイ対象外。

## テストで重点的に守る境界

詳細は `docs/testing/TEST_RULE.md`。壊れ方が静かな以下の 4 領域は代表フローの integration テストとファイルを分け、境界値まで網羅する。

1. **時刻・期限（`*.time.test.ts`）**: JST 日跨ぎ・月/年跨ぎ・うるう年、トークン期限・grace・招待期限・Cron スロット・鮮度閾値の「ちょうど / ±1」。**`Date.now()` 直参照は禁止**（時刻は引数で注入）。
2. **権限マトリクス（`permissions.test.ts`）**: ロール（admin / staff）× 組織種別（運営 / テナント）× 認証状態（未認証 / 期限切れ / 別鍵署名）× 未知パス（default-deny）を表駆動で全エンドポイント検証。
3. **テナント分離（`tenant-isolation.test.ts`）**: 複数テナントを同時投入し、越境 read / write / 偽装入力がすべて拒否されることを各サービス最低 1 本検証。
4. **障害フォールバック**: 通知・同期・KV の best-effort 経路は、失敗を握りつぶした事実（ログ・戻り値・冪等キーの状態）まで assert する。

## サービスカタログと構成

SPA サービスと Worker 専用サービスの登録情報は root [`service-catalog.json`](./service-catalog.json) が単一ソース。

| パッケージ | 種別 | dev port | 責務 |
|---|---|---|---|
| `services/example_service` (`@app/example_service`) | SPA+API Worker + D1 | 5173 | **Web-only サービス雛形**（本番 deploy 対象外・native CI 対象外） |
| `services/admin` (`@app/admin`) | SPA+API Worker + D1 + Tauri | 5174 | 組織・ユーザー・招待・認証（RS256 JWT / D1 原子的 lockout）の源泉 + 各ドメインへの組織同期 |
| `services/example_tauri_service` (`@app/example_tauri_service`) | SPA+API Worker + D1 + Tauri | 5175 | **Web + Tauri サービス雛形**（本番 deploy 対象外・Rust/native CI 対象） |
| `services/notifier` (`@app/notifier`) | 内部 API Worker + KV | — | 同期通知送信（`POST /api/internal/send`・KV 24h 冪等・Resend、未設定時は 502 fail close） |
| `services/ops` (`@app/ops`) | Cron + Workflows Worker + R2 | — | D1 世代バックアップ（R2 + RSA 署名 manifest）+ 鮮度/容量/死活/同期ドリフト監視 |
| `packages/contracts` (`@app/contracts`) | TS ライブラリ | — | Zod スキーマ単一ソース |
| `packages/ui` (`@app/ui`) | TS/TSX + `theme.css` | — | デザイントークン単一ソース + 共有 UI プリミティブ |
| `packages/shared` (`@app/shared`) | TS ライブラリ | — | 認証検証・Hono ミドルウェア・内部呼び出し・JST 日付・GA4 解析 |

## エージェント運用とスキル・ツール

- **ワークスペーススキル（`.agents/skills/`、`.claude/skills` は symlink）**:
  - `check`: `pnpm check` の全ゲートを実行し、失敗原因を切り分けて緑になるまで修正する。
  - `new-service`: 新サービス追加時に必ず使用。コピー前に `Web only`（推奨）/ `Web + Tauri` をユーザーに確認してから雛形をコピーする。root `Makefile` の `DEV_ALL_SERVICES`、root `package.json` の test chain、CI の e2e matrix、ordered protected-production deploy chain を更新し、`service-catalog.json` 登録後に `node scripts/service-catalog.mjs validate-repository` を通す。Rust/Tauri gate と native Make/workflow は `Web + Tauri` の場合のみ登録し、`tauri-boundary.json` の `releaseOrigin` と storage 設定をすべて新サービス向けに更新・レビューする。
  - `design-select`: 新規画面・大幅 UI 変更時に 2〜3 案の HTML モックをローカルプレビューサーバで提示し、ユーザーの選択後に実装する。
- **一次情報の確認（当て推量禁止）**: Cloudflare 仕様は `.mcp.json` / `.codex/config.toml` に定義された read-only の `cloudflare-docs` MCP を優先し、ライブラリ API はインストール済みパッケージの型定義と公式ドキュメントで確認する。
- **並行作業（git worktree）**: `make worktree/new name=<branch>` / `make worktree/rm name=<branch>` で `.wrangler/state` を隔離できる。
- **Git / PR 規約**: デフォルトブランチ直接作業は避けてブランチを切る。Conventional Commits 必須、PR には US-ID / タスク ID を明記。コミット・push はユーザーの明示的な依頼があるときのみ実行する。

## タスク別ロードガイド（必要時のみ参照）

| 作業内容 | 参照ドキュメント |
|---|---|
| UI の新規作成・変更 | [`docs/frontend/DESIGN_RULE.md`](./docs/frontend/DESIGN_RULE.md) |
| 新機能・仕様変更（SDD） | [`docs/spec-workflow/SPEC_WORKFLOW.md`](./docs/spec-workflow/SPEC_WORKFLOW.md) |
| 新サービス追加 | [`specs/README.md`](./specs/README.md) + `.agents/skills/new-service/SKILL.md` |
| API ルート・契約追加 | [`docs/api/API_RULE.md`](./docs/api/API_RULE.md) |
| DB スキーマ・マイグレーション | [`docs/database/DATABASE_RULE.md`](./docs/database/DATABASE_RULE.md) |
| テスト設計・E2E 追跡性 | [`docs/testing/TEST_RULE.md`](./docs/testing/TEST_RULE.md) / [`docs/testing/E2E_TRACEABILITY.md`](./docs/testing/E2E_TRACEABILITY.md) |
| Cloudflare 初期構築・デプロイ | [`docs/howto/cloudflare-setup.md`](./docs/howto/cloudflare-setup.md) / [`docs/howto/deploy.md`](./docs/howto/deploy.md) / [`docs/architecture/infra.md`](./docs/architecture/infra.md) |
| 無料枠の上限と設計対処 | [`docs/howto/free-tier-limits.md`](./docs/howto/free-tier-limits.md) |
| バックアップとリストア | [`docs/howto/restore.md`](./docs/howto/restore.md) |
| 通知（Queue なし同期設計） | [`docs/howto/notifications.md`](./docs/howto/notifications.md) |
| Tauri 開発・配布準備 | [`docs/howto/tauri-example-service.md`](./docs/howto/tauri-example-service.md) / [`docs/howto/tauri-distribution.md`](./docs/howto/tauri-distribution.md) |
| エージェント開発体制 | [`docs/howto/agent-development.md`](./docs/howto/agent-development.md) |
| 依存関係の追加・削除・更新 | [`docs/howto/dependency-management.md`](./docs/howto/dependency-management.md) |
| LLM 組み込み機能（該当タスクのみ） | [`docs/security/AI_GUARDRAILS_RULE.md`](./docs/security/AI_GUARDRAILS_RULE.md) |
