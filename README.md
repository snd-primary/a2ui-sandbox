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

画面の「部品セット」で、AI に使わせるカタログを切り替えられる。
- **専用部品あり**（akiya）：所在地・相続人・状態カード・方針比較・お知らせ、の空き家相談用の部品を足したカタログ
- **汎用部品のみ**（basic）：標準カタログだけ。段階2の見た目違いカタログでも描画できる

### 生成フォームの評価

```bash
pnpm eval                # 全ケースを1回ずつ（server/.env の認証を使う）
pnpm eval main short     # ケースを指定
REPEAT=3 pnpm eval       # 各ケースを3回（生成はぶれるので傾向を見る）
CATALOG=basic pnpm eval  # 汎用部品だけで生成させる（省略時は専用部品ありの akiya）
```

テストケースは `server/eval/cases.ts`、観点は `docs/scenario.md`。結果は `server/eval/results/<日時>/summary.md` に出る。

## 公開（Cloudflare Workers）

```bash
pnpm --dir server exec wrangler login                        # 初回だけ
pnpm run deploy                                              # ビルドしてデプロイ
pnpm --dir server exec wrangler secret put GEMINI_API_KEY    # 初回だけ。キーを貼り付ける
pnpm --dir server exec wrangler secret put TYPESAFE_API_KEY  # 初回だけ
```

誰でも触れるので、1人が1分間に送れる回数と、1日に AI を呼ぶ回数の合計に上限を付けている（`server/wrangler.jsonc`）。
`DAILY_LIMIT_GEMINI` か `DAILY_LIMIT_JEV` を 0 にしてデプロイし直すと、その AI を止められる。
エラーの詳しい内容は `pnpm --dir server exec wrangler tail` で見る。

## 構成

- `src/messages/index.ts` … 段階1で手書きした「売りたい」フォームの A2UI メッセージ
- `src/a2ui/processor.ts` … MessageProcessor の作成と標準カタログの初期化
- `src/a2ui/SurfaceHost.tsx` … processor が持つ surface をすべて描画する入れ物
- `src/catalogs/kicchiri`・`yawaraka` … 段階2の自前カタログ（同じ部品の見た目違い）
- `src/catalogs/akiya` … 空き家相談の専用部品の React 実装
- `catalog/akiya/catalog.json` … 専用カタログの仕様（AI に渡す JSON Schema）。サーバーが読む
- `src/stages/Stage2Compare.tsx` … 同じ JSON を3つのカタログで並べて描画
- `src/service/ServicePage.tsx` … サービス画面（A2UI と Jev の素振りのための架空のサービス「あきや相談室」。実在しない。画面の最上部とフッターにもその旨を表示）。相談文をサーバーに送り、返ってきた A2UI を描画。送信ボタンで次の画面へ。AI・部品セットの切り替えは相談欄の上、生成時間と生の出力は生成フォームの上（「検証用」の帯）
- `src/service/Site.tsx` / `service.css` … ヘッダー・紹介・よくある質問・フッターと見た目
- `#dev`（`http://localhost:5173/#dev`）… 段階1〜2 の見比べと評価結果のビューア
- `#staff`（`http://localhost:5173/#staff`）… 担当者の画面（`src/service/StaffPage.tsx`）。送信された相談の元の文章と回答を読む
- `src/service/submissions.ts` … 送信された値を、そのときのフォームの A2UI と突き合わせて「質問と答え」に直し、担当者の画面に渡す。控えは相談者のブラウザ（localStorage）にだけ置くので、見えるのは同じブラウザから送った相談だけ
- `server/agent.ts` … Gemini を呼び、`@a2ui/agent` で出力を検証して A2UI 1.0 の JSON に変換する本体
- `server/index.ts` … agent.ts を HTTP（POST /api/turn）で公開する、手元用の Node サーバー
- `server/worker.ts`・`wrangler.jsonc` … 公開用（Cloudflare Workers）の入口と設定。index.ts と同じ API に、利用回数の上限などを足したもの
- `server/eval/` … 生成フォームのテストケース（cases.ts）、自動チェック（checks.ts）、実行スクリプト（run.ts）
- `docs/scenario.md` … ペルソナと、フォームが解決する課題・評価の観点

## Jev 版（TypeSafe AI）と比べる

Gemini 版はそのままに、[Jev](https://typesafe.ai) で組み立てる道を並べてあります（`server/jevAgent.ts`）。

- Gemini … 相談文を読んで、フォーム（A2UI Express）そのものを書く
- Jev … 「相続した物件か（はい/いいえ）」「売る/貸す/管理/迷い のどれか」などの決まった質問に型つきで答えるだけ。フォームはその答えをもとにテンプレートが組み立てる（部品セットは専用部品あり固定）
- 市区町村 … Jev は地名を抜き出せないので、相談文を全国の市区町村一覧（`server/cities.json`、総務省のコード表から作成）と照合して入れる（`server/findCity.ts`）。1つに決まらなければ空欄

使い方:

1. `server/.env` に `TYPESAFE_API_KEY=...` を書く（console.typesafe.ai で発行。有料）
2. 画面: 相談欄の上の「検証用」の帯で「AI: Jev」を選んで相談する。生成にかかった秒数はフォームの上に表示される
3. 評価: `ENGINE=jev pnpm eval`。summary.md に応答時間の平均・中央値が出る

キーなしで配線だけ試すときは `pnpm server:mock`（Jev も固定の答えを返す）。
