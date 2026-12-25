# ops — サービス固有エージェント指示

ルート [`AGENTS.md`](../../AGENTS.md) を継承し、`@app/ops` 固有のバックアップ・監視・署名検証・権限分離境界を定義する。

## 役割とスコープ

`ops` は UI や D1 を持たない **Cron + Cloudflare Workflows 運用基盤 Worker**（R2 `BACKUPS` + Workflow `BACKUP_WF` + `ADMIN` / `NOTIFIER` service bindings）である。
- 各サービスの D1 を個別に REST export して非公開 R2 バケットへ世代保存し、RSA 署名付き `latest.json` マニフェストを更新する。
- バックアップ鮮度・D1 容量・各サービス死活・組織同期ドリフトを定期監視し、異常時は `notifier` 経由でアラート送信する。

## 主要ファイルと責務

| パス | 責務 |
|---|---|
| `src/index.ts` | Worker `fetch` / `scheduled`、`BackupWorkflow`、死活/容量/同期ドリフト監視オーケストレーション |
| `src/d1-export.ts` | Cloudflare REST API 経由の D1 export ポーリング・取得 |
| `src/r2-policy.ts` | バックアップ R2 バケットの非公開ポリシー検証 |
| `src/lib/backup.ts` | JST スロット計算、鮮度判定、世代保持（retention/prune）、容量閾値の純粋ロジック |
| `src/lib/` (manifest signature) | `latest.json` の RSA 署名生成・検証 |
| `test/` | 純粋ロジック、JST 時刻境界、D1 export、署名、R2 ポリシー、Workflow 結合テスト |
| `wrangler.jsonc` | R2、Workflow、service bindings、UTC Cron、公開設定値（`BACKUP_SIGNING_PUBLIC_KEY` 等） |

## 非交渉の境界

- **決定論的バックアップと安全な世代管理**:
  - 各 D1 は独立して export し、cross-D1 アクセスは行わない。
  - R2 オブジェクトキー・JST スロットキー・prune 計画は決定論的に保ち、新規バックアップの正常完了を確認するまで古い世代を削除しない。同一スロットに不整合オブジェクトが存在する場合は上書き・削除せず `backup_generation_conflict` を通知して隔離を促す。
  - Workflow では一時障害（リトライ対象）と恒久障害（`NonRetryableError`）を明確に分離し、無限リトライを防ぐ。
- **最小権限トークンと署名鍵の分離**:
  - `D1_EXPORT_API_TOKEN`（D1 export 読取専用）、`R2_POLICY_CHECK_API_TOKEN`、リストア用 operator token、CI deploy token は用途ごとに分離し流用しない。
  - `BACKUP_SIGNING_PRIVATE_KEY` は `latest.json` 署名専用 secret とし、JWT 署名鍵や内部 API 鍵と絶対に共用しない。`latest.json` の account / bucket メタデータがレビュー済み設定と不一致なら鮮度検査を fail close する。
- **内部通信とアラート信頼性**:
  - `ADMIN` / `NOTIFIER` は service binding で呼び、通知には `x-internal-caller=ops` + `OPS_TO_NOTIFIER_KEY` を使う。本番の `OPS_ALERT_EMAIL` 未設定や placeholder 宛送信を成功扱いしない。
  - アラート通知自体の失敗は監視・バックアップ本体の成否と分離してログ・戻り値に記録し、本来の障害を隠蔽しない。

## コマンド

```sh
pnpm --filter @app/ops dev         # ローカル起動
pnpm --filter @app/ops test        # Worker 単体・結合テスト (4指標すべて 80% 以上)
pnpm --filter @app/ops typecheck   # wrangler types + tsc
pnpm --filter @app/ops build       # dry-run バンドル検証
pnpm --filter @app/ops cf-typegen  # Worker 型再生成
```

（※SPA・D1 マイグレーション・Playwright E2E は持たない。本番の backup / restore をテスト代わりに実行しない。）

## 変更別の必須テスト

- **世代・容量ロジック**: `test/backup.test.ts` で保持世代数・ソート・重複スロット・容量閾値・prune 計画を表駆動で検証。
- **時刻・Cron 境界**: `test/backup.time.test.ts` で固定 `now: Date` を注入し、UTC↔JST 変換・am/pm スロット・日/月/年跨ぎ・うるう年・鮮度閾値（ちょうど / ±1）を検証（`Date.now()` 禁止）。
- **外部連携・署名・結合**: `test/d1-export.test.ts`、`test/manifest-signature.test.ts`、`test/r2-policy.test.ts`、`test/ops.integration.test.ts` で異常系と通知失敗フォールバックまで assert。

## 完了条件と同期対象ドキュメント

`ops` の `test`・`typecheck`・`build` とルートの **`pnpm check`** をすべて緑にする。保持世代・R2 キー構造・署名検証・Cron・リストア手順を変更した場合は `docs/howto/restore.md`、`docs/howto/free-tier-limits.md`、`docs/howto/deploy.md`、`CODEMAP.md` を同時更新する。
