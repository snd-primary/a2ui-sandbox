# a2ui-sandbox

A2UI 1.0 を体感するための素振りリポジトリ。方針や進め方は [CLAUDE.md](./CLAUDE.md) を参照。

## 動かし方

```bash
pnpm install
pnpm --dir server install   # 段階3のサーバー用
```

### 段階1〜2（手書き JSON の描画と見比べ）

```bash
pnpm dev
```

### 段階3（Gemini につなぐ）

1. `server/.env.example` をコピーして `server/.env` を作り、`GEMINI_API_KEY` を入れる
2. ターミナルを2つ開いて、それぞれで起動する

```bash
pnpm server   # Gemini を呼ぶサーバー（http://localhost:8787）
pnpm dev      # 画面（/api はサーバーに転送される）
```

キーなしで配線だけ試すなら `pnpm server:mock`（Gemini を呼ばず固定の返答を返す）。

### 生成フォームの評価

```bash
pnpm eval                # 全ケースを1回ずつ（server/.env の認証を使う）
pnpm eval main short     # ケースを指定
REPEAT=3 pnpm eval       # 各ケースを3回（生成はぶれるので傾向を見る）
```

テストケースは `server/eval/cases.ts`、観点は `docs/scenario.md`。結果は `server/eval/results/<日時>/summary.md` に出る。

## 構成

- `src/messages/index.ts` … 段階1で手書きした「売りたい」フォームの A2UI メッセージ
- `src/a2ui/processor.ts` … MessageProcessor の作成と標準カタログの初期化
- `src/a2ui/SurfaceHost.tsx` … processor が持つ surface をすべて描画する入れ物
- `src/catalogs/` … 段階2の自前カタログ（きっちり／やわらか）
- `src/stages/Stage2Compare.tsx` … 同じ JSON を3つのカタログで並べて描画
- `src/stages/Stage3Agent.tsx` … 相談文をサーバーに送り、返ってきた A2UI を描画。送信ボタンで次の画面へ
- `server/agent.ts` … Gemini を呼び、`@a2ui/agent` で出力を検証して A2UI 1.0 の JSON に変換する本体
- `server/index.ts` … agent.ts を HTTP（POST /api/turn）で公開するサーバー
- `server/eval/` … 生成フォームのテストケース（cases.ts）、自動チェック（checks.ts）、実行スクリプト（run.ts）
- `docs/scenario.md` … ペルソナと、フォームが解決する課題・評価の観点
