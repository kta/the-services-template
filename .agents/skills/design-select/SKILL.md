---
name: design-select
description: Present 2-3 distinct UI design candidates as interactive HTML mockups in a local preview server so the user can click to choose before React implementation. Use when creating a new screen, redesigning a layout, or making major visual UI changes.
---

# design-select — ブラウザ比較による UI デザイン選択

新規画面の作成や大幅な UI 変更では、**いきなり React / TSX を書かず、方向性の異なる 2〜3 案を実物大 HTML モックとしてブラウザに提示し、ユーザーが選択してから実装する**。
（※軽微な文言・余白調整には不要。`docs/frontend/DESIGN_RULE.md` パス 1 のテキスト提示のみでよい。）

プレビューサーバ運用の詳細は [`references/visual-companion.md`](./references/visual-companion.md) を参照。

## ワークフロー

1. **候補を計画する（コード作成前）**
   - `docs/frontend/DESIGN_RULE.md` パス 1（題材 → トークン計画 → シグネチャ要素 → 自己批評）を候補ごとに実施し、2〜3 案を設計する。
   - 各案は**題材・レイアウト構造・タイポグラフィ軸**で明確に差別化する（色違いだけの複数案や NEVER 表に抵触する AI デフォルト風デザインは禁止）。

2. **ローカルプレビューサーバを起動する**
   ```sh
   bash .agents/skills/design-select/scripts/start-server.sh \
     --project-dir "$(git rev-parse --show-toplevel)" --open
   ```
   - `--project-dir` は絶対パス必須。返却 JSON の完全な `url`（`?key=...` 付き）と `screen_dir` / `state_dir` を控える。

3. **候補 HTML を `screen_dir` に出力する**
   - `references/visual-companion.md` の汎用モードはフラグメント対応だが、**`design-select` ではホストフレームの CSS 干渉を避けて各案の独自トークンを正確に比較するため、必ず完全な HTML 文書（`<!DOCTYPE html>` 開始）として出力する**（クリック記録用 `helper.js` はサーバが自動注入する）。
   - ファイル名は毎回新規にする（例: `design-candidates.html` → 再提示時は `design-candidates-v2.html`）。
   - 各案を実物大の 1 画面モックとして並べ、ルート要素に `data-choice="a|b|c"` と `onclick="toggleSelect(this)"` を付与し、案の境界に「案 A: <題材名> — クリックで選択」の案内帯を置く。
   - 各案のトークンは `<style>` 内の CSS カスタムプロパティで表現し、文言は実業務データ相当にする（Lorem ipsum・`{placeholder}` 禁止）。

4. **ユーザー選択を待つ**
   - `?key=...` 付きの完全な URL と各案の要点を提示し、ブラウザでのクリック選択とフィードバックを依頼してターンを終える。

5. **選択結果の反映とモック台帳化**
   - 次ターンで `$STATE_DIR/events`（JSONL の最終 `choice`）とユーザー発言を確認する。追加調整が必要なら `-v2.html` で再提示する。
   - 採用案の HTML を `docs/frontend/mockups/<画面名>/` にコピーして記録し、不採用の方向性は `docs/frontend/mockups/README.md` に理由とともに追記する（`DESIGN_RULE.md` §6）。

6. **トークン反映と React 実装・後始末**
   - 採用案のトークンを `packages/ui/src/theme.css` に反映し、`DESIGN_RULE.md` パス 2 に従ってセマンティックトークン経由で React 実装する（モックの inline CSS の直貼り禁止）。
   - 完了後に `bash .agents/skills/design-select/scripts/stop-server.sh "$SESSION_DIR"` でサーバを停止する。
