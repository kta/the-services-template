# admin — サービス固有エージェント指示

ルート [`AGENTS.md`](../../AGENTS.md) を継承し、`@app/admin` 固有の認証・組織管理・同期境界を定義する。認証・organization・service binding に関わる変更は高リスクのため、必ず SDD / TDD と人間の事前承認を経て進める。

## 役割とスコープ

`admin` は運営管理コンソール（React SPA + Hono API + Tauri shell + 専用 D1）であり、以下の**唯一の源泉（Source of Truth）**である。
- **組織管理**: organization・plan・有効/無効状態
- **アイデンティティ**: user・role・invitation
- **認証基盤**: login・RS256 access JWT 署名・HttpOnly refresh token rotation/revocation・D1 原子的 login lockout
- **組織同期**: 各 deployable domain への service binding upsert と hourly reconciliation Cron

本番環境では `service-catalog.json` の `deployable: true` な domain binding/key tuple と `NOTIFIER` のみを持ち、deployable domain が 0 件のときは `ADMIN_DOMAIN_IDENTITIES=[]` で reconcile をスキップする（`EXAMPLE_SERVICE` binding/key はローカル dev/test 専用）。他サービスの D1 を直接参照しない。

## 主要ファイルと責務

| パス | 責務 |
|---|---|
| `src/worker/index.ts` | Hono RPC ルート、Cookie 境界、認可、組織/招待 API、Cron ハンドラ |
| `src/worker/auth/service.ts` | login、refresh rotation、招待受諾、session revoke |
| `src/worker/db/schema.ts` | 認証・組織・監査イベントの Drizzle D1 スキーマ |
| `src/worker/sync.ts` | 各 domain service への型付き upsert / list 呼び出し |
| `src/worker/reconcile.ts` | ドリフト検知と上限付き再同期オーケストレーション |
| `src/web/auth/` | access token のメモリ保持と refresh Cookie セッション管理 |
| `src/web/routes/` | Login / Invite / Orgs 画面 |
| `src-tauri/` / `tauri-boundary.json` | Tauri ネイティブシェル、固定 API origin、ストレージ境界マニフェスト |
| `test/` / `e2e/` | 時刻境界・権限表・結合・同期照合テストと Playwright E2E |
| `seed.mjs` | ローカル専用初期データ投入 |

## 非交渉の境界

- **認証契約とクレデンシャル保護**:
  - 認証スキーマ変更は `packages/contracts` / `packages/shared` を含め人間承認が必須。独自トークンや Cookie 形式を追加しない。
  - Access token はメモリ保持のみ、refresh token は HttpOnly Cookie のみ（`localStorage` 等への認証情報保存は禁止）。
  - パスワードはクライアント側ストレッチ後の値にサーバ側 `AUTH_PEPPER` を組み合わせる。平文パスワードや pepper を DB・ログ・レスポンスに出さない。
  - 401（未認証・期限切れ）と 403（認証済み権限不足）を厳密に区別し、role だけでなく運営 org / テナント org の種別も検証する（未知ルートは default-deny）。
  - 認証・失敗イベントはセキュリティ監査証跡として欠落させない。
- **鍵と Secret の分離**:
  - `JWT_PRIVATE_KEY` と `AUTH_PEPPER` は `admin` 専用 secret（他 Worker や Tauri shell へ絶対に渡さない）。
  - 各 deployable domain と共有するのは公開鍵 `JWT_PUBLIC_KEY`、方向別の `ADMIN_TO_<DOMAIN>_KEY`、および live-session 照合用の `DOMAIN_TO_ADMIN_KEY` のみ（鍵の使い回し禁止）。`AUTH_DEV_PRIVATE_KEY` / `AUTH_DEV_GRANT` はローカル専用。
- **組織同期と通知フォールバック**:
  - 組織同期は Hono RPC + service binding + `x-internal-key` で行い、`service-catalog.json`・`ADMIN_DOMAIN_IDENTITIES`・生成 `Env` を常に一致させる。
  - Domain 側の同期 lease は 2 時間で fail close するため、reconcile の失敗や上限（無制限 fan-out 禁止）を無音で握りつぶさない。
  - `notifier` 呼び出しは `x-internal-caller=admin` + `ADMIN_TO_NOTIFIER_KEY` を使う。招待メール送信失敗時の招待リンク UI フォールバックを削除・偽装しない。

## コマンド

```sh
make dev/admin                                # 単体起動 (:5174, strictPort)
make dev/all                                  # domain binding 連携込みで起動
make dev/admin/tauri                          # Tauri desktop 起動（Web dev server と同時起動不可）
pnpm --filter @app/admin test                 # Worker / integration (4指標すべて 80% 以上)
pnpm --filter @app/admin test:web             # React / jsdom (4指標すべて 60% 以上)
pnpm --filter @app/admin test:all             # Worker + Web 両方実行
pnpm --filter @app/admin e2e                  # Playwright E2E
pnpm --filter @app/admin typecheck            # wrangler types + tsc
pnpm --filter @app/admin db:generate          # Drizzle migration 生成
pnpm --filter @app/admin db:migrate:local     # ローカル D1 適用
pnpm --filter @app/admin db:seed:local        # ローカル seed
node scripts/check-native-release.mjs admin   # Tauri unsigned release 境界検査
```

## 変更別の必須テスト

- **ルート追加・変更**: `test/permissions.test.ts` の権限マトリクス（role × org 種別 × 未認証/期限切れ/別鍵 × 未知パス）に行を追加。
- **認証・期限ロジック**: `test/auth.time.test.ts` で固定時刻注入により期限・grace・lockout・招待有効期限の境界値（ちょうど / ±1 秒）を検証。
- **組織・招待フロー**: `test/admin.integration.test.ts` で D1 状態・Cookie・監査イベント・通知フォールバック・テナント境界を検証。
- **同期・照合**: `test/reconcile.test.ts` でドリフト検知・1 回の処理上限・部分失敗・通知失敗を検証。
- **UI 変更**: 対応する `src/web/**/*.test.tsx` を先に Red にしてから実装し、`test:web` と `e2e` を通す。

## 完了条件と同期対象ドキュメント

対象テスト、`typecheck`、必要な `e2e`、`pnpm run test:traceability`、およびルートの **`pnpm check`** をすべて緑にする。認証フロー・鍵境界・同期仕様を変更した場合は [`CODEMAP.md`](../../CODEMAP.md) と `docs/howto/deploy.md` を同時更新する。
