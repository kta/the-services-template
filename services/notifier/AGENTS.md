# notifier — サービス固有エージェント指示

ルート [`AGENTS.md`](../../AGENTS.md) を継承し、`@app/notifier` 固有の配信保証・caller 認可・secret 境界を定義する。

## 役割とスコープ

`notifier` は UI や D1 を持たない**内部専用の同期通知 Worker**（Hono + KV `DEDUPE` + Resend）である。
- `POST /api/internal/send` を service binding 経由で受け、KV（TTL 24 時間）と Resend `Idempotency-Key` による best-effort 重複抑止を行う。
- Queue・永続 outbox・exactly-once 配信は提供しない（Queues の導入は人間承認が必要なアーキテクチャ変更）。
- 送信プロバイダ未設定時は成功を偽装せず **502 で fail close** する。

## 主要ファイルと責務

| パス | 責務 |
|---|---|
| `src/index.ts` | Hono 内部 API、caller 別内部認証、通知種別 allowlist、KV 重複抑止、HTTP ステータス制御 |
| `src/senders.ts` | メール文面フォーマット、Resend 送信アダプタ、明示的ローカル用 `LogSender` |
| `test/notifier.integration.test.ts` | 内部認証、caller 境界、KV 連携、プロバイダ障害時の結合テスト |
| `test/dedupe.time.test.ts` | 24 時間 TTL と時刻境界テスト |
| `test/senders.test.ts` | テンプレート整形、送信元アドレス、idempotency ヘッダ検証 |
| `wrangler.jsonc` | `DEDUPE` KV バインディングと非機密 `MAIL_FROM` |

## 非交渉の境界

- **Caller 別の鍵分離と通知種別 Allowlist**:
  - `x-internal-caller`（`admin` / `domain` / `ops`）と `x-internal-key` の組を、それぞれ固有の `ADMIN_TO_NOTIFIER_KEY` / `DOMAIN_TO_NOTIFIER_KEY` / `OPS_TO_NOTIFIER_KEY`（32 bytes 以上）と照合する。未設定・不一致・別 caller の鍵はすべて fail close する。
  - Caller ごとの送信可能 `type` を厳格に制限する（`admin`: `user.invited` / `ops.sync_drift`、`domain`: `item.created`、`ops`: `ops.*`）。
- **Zod 契約と機密保護**:
  - リクエスト検証は `packages/contracts` の `NotificationJob` + `zValidator` を単一ソースとする。
  - `RESEND_API_KEY` と内部鍵は secret とし、ログ・レスポンス・メール本文に不要なトークンや生ペイロードを出力しない。
  - `MAIL_DEV_LOG=true` はローカル開発の明示指定時のみ有効とし、本番の未設定時に暗黙フォールバックさせない。
- **冪等性とエラー処理**:
  - Dedupe キーは `<caller>:<job.id>` から決定論的に生成し、Resend API にも同一キーを渡す。Resend の非 2xx 応答は失敗として扱う。
  - KV 読み書き障害時は送信を試みる best-effort 経路とし、ログ・レスポンス・キー状態をテストで固定する。

## コマンド

```sh
make dev/notifier                      # ローカル起動
pnpm --filter @app/notifier test       # Worker 単体・結合テスト (4指標すべて 80% 以上)
pnpm --filter @app/notifier typecheck  # wrangler types + tsc
pnpm --filter @app/notifier build      # dry-run バンドル検証
pnpm --filter @app/notifier cf-typegen # Worker 型再生成
```

（※SPA・D1・Playwright E2E は持たない。）

## 変更別の必須テスト

- **認証・契約変更**: `packages/contracts/src/notification.ts` を先に更新し、鍵欠落/不一致・別 caller 越境・未知 `type`・全 `type` の非空 subject/body を検証。
- **重複抑止・TTL**: `test/dedupe.time.test.ts` で固定時刻注入により TTL 直前・ちょうど・直後および送信失敗後の再送可否を検証。
- **KV / 送信障害**: KV get/put 失敗や Resend 非 2xx 時のステータス・ログ・冪等キー有無を assert。

## 完了条件と同期対象ドキュメント

`notifier` の `test`・`typecheck`・`build` とルートの **`pnpm check`** をすべて緑にする。配信保証・TTL・caller allowlist・secret 名を変更した場合は `docs/howto/notifications.md`、`CODEMAP.md`、`docs/howto/deploy.md` を同時更新する。
