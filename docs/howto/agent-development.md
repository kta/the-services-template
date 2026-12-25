# エージェント開発体制とハーネス設計

このリポジトリは AI コーディングエージェント（Claude Code / Codex / Cursor / GitHub Copilot / Antigravity / Gemini CLI 等）がツール差なく安全・自律的に開発できるよう設計されている。

## 1. 指示とスキルの単一ソース（Progressive Disclosure）

- **`AGENTS.md`（ルート + 各 `services/<name>/AGENTS.md`）**: 全エージェント共通の正規指示書。エージェントは作業対象ディレクトリの階層に応じてルート規約とサービス固有規約を重ねて適用する。
- **`CLAUDE.md`**: 同階層の `AGENTS.md` への**シンボリックリンク**（`scripts/check-agent-compat.sh` が実体重複やリンク切れを CI で拒否する）。
- **`.github/copilot-instructions.md`**: GitHub Copilot 向けの要約ポインタ（詳細は `AGENTS.md` を参照させる）。
- **`.agents/skills/*/SKILL.md`（`.claude/skills` は symlink）**: `check`、`new-service`、`design-select` などの手順型ワークフロー。通常時はフロントマターの `name` / `description` のみをコンテキストに載せ、該当タスク時のみ本文を展開することでコンテキスト汚染を防ぐ。
- **バージョン番号の非記載原則**: README や指示書・ドキュメント本文にはツールやライブラリのバージョン番号を書かない（自動更新 PR と乖離するため）。バージョンは `mise.toml`、`package.json`、`pnpm-workspace.yaml`、`rust-toolchain.toml`、`versions.tf` を単一ソースとする。

## 2. 完了の定義（決定論的フィードバックループ）

**`pnpm check`**（= `make check`）が緑であることが完了の定義。
- `lint`（Biome + Tauri 境界 AST 検査）
- `deps:check`（Knip による未使用・未宣言・誤分類依存の検出）
- `infra:check`（Terraform format / validate）
- `typecheck`（`wrangler types` + 全 workspace の `tsc --noEmit`）
- `test`（agent-compat、各種セキュリティ/デプロイ境界テスト、Worker/React Web カバレッジゲート、Approved UC/AC の E2E 追跡性検査）

「必ず守らせたい制約」はプロンプトのお願いではなく、`scripts/check-*.mjs`・`lefthook.yml`・GitHub Actions `CI / verify` の決定論的ゲートとして実装する。

## 3. デザイン品質の 2 層ガードレール

1. **決定論的制約**: 色・フォント・角丸は `packages/ui/src/theme.css` のセマンティックトークンのみ。Tailwind デフォルト色や任意値クラスは禁止。
2. **選択的ワークフロー**: UI タスク時のみ `docs/frontend/DESIGN_RULE.md` と `design-select` スキルをロードし、トークン計画（パス 1）→ ブラウザ上での HTML モック比較・人間選択 → React 実装（パス 2）の順に進める。

## 4. MCP とツールチェーン

- **Read-only Cloudflare Docs MCP**: `.mcp.json`（Claude Code / Cursor 等）と `.codex/config.toml`（Codex）に `cloudflare-docs` MCP を構成済み。最新仕様を一次情報で確認でき、学習データの陳腐化による当て推量を防ぐ。書き込み系 MCP は誤操作防止のためリポジトリに同梱しない。
- **決定論的ツールチェーン**: `mise.toml` と `rust-toolchain.toml` でランタイムと CLI を固定（`mise install`）。

## 5. 標準開発ループ

1. **Issue**: `.github/ISSUE_TEMPLATE/agent-task.yml` で Goal / Service / Given-When-Then 受け入れ基準 / スコープを定義。
2. **Spec (SDD)**: 挙動変更を伴う場合は `specs/<service>/features/<NNN>-<slug>/spec.md` を先に作成・承認（`docs/spec-workflow/SPEC_WORKFLOW.md`）。
3. **Test-First (TDD)**: Worker・React Web・共有 UI いずれも先に期待どおり失敗するテスト（Red）を確認してから実装（Green → Refactor）。
4. **E2E Traceability**: Approved `spec.md` の全 `UC-*` / `AC-*` を Playwright テストの `@e2e-covers` に 1:1 対応付け、`pnpm run test:traceability` を通す。
5. **PR & CI**: Conventional Commits + US-ID 明記。本番 deploy と secret 反映は保護された `main` ブランチの GitHub Actions `production` environment のみから実行する。
6. **依存関係の継続更新**: Dependabot（脆弱性アラート・セキュリティ更新・週次バージョン更新）と Renovate で監視し、すべて同じ `pnpm check` ゲートを通す。

## 6. 並行開発（git worktree）

```sh
make worktree/new name=agent-1   # ../<repo>-worktrees/agent-1 を作成 + 依存導入
make worktree/rm  name=agent-1
```

`.wrangler/state`（ローカル D1 / KV）は worktree ごとに分離されるため、複数エージェントを並列実行しても状態が衝突しない。
