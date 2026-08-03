# カレンダーボックス — みんなのイベント共有カレンダー

1つのイベントを、**自分だけ / グループ / 一般公開**に同時に出し分けられる共有カレンダーです。
公開用カレンダーへの再入力は不要で、見る人によって表示される内容が変わります。

## なぜ作ったか

TimeTree を使っていて困っていた点を解消することが出発点です。

| TimeTree の課題 | このアプリでの解決 |
| --- | --- |
| API / MCP に対応していない | REST API v1 と MCP サーバーを標準で用意 |
| グループのイベントを一般公開できない | 1つのイベントがグループ共有と一般公開を**同時に**持てる |
| 一般公開するには公開用カレンダーに再入力が必要 | 再入力なし。同じレコードのまま公開範囲を足すだけ |
| どちらかへの登録を忘れるトラブルが多発 | レコードが1つしかないので、そもそも登録漏れが起きない |

## 設計の中心にある3つの考え方

### 1. 公開範囲は「加算的」

イベントの状態は排他的な1つの値ではなく、独立した2軸の足し算です。

```
所有者          … 常に全部見える
+ groupShares[] … 共有したグループのメンバーが「公開欄 + グループ欄」を見る
+ isPublic      … 誰でも「公開欄」だけを見る（グループ共有と併用できる）
```

だから「ファンクラブ内には集合場所も共有しつつ、一般のファンにはライブ情報だけ公開する」が
**1つのイベントで**成立します。二重入力も、片方の更新忘れもありません。

### 2. 入力欄をスコープごとに物理分離

書く場所そのものを分けています。

| 欄 | 見える人 |
| --- | --- |
| 🌐 **公開欄**（イベント名・会場・説明） | 一般公開すれば誰でも |
| 👥 **グループ欄**（集合場所・連絡事項） | 共有先グループのメンバーまで |
| 🔒 **非公開欄**（自分用メモ） | 本人のみ |

重要なのは、これが**サーバー側で強制されている**ことです。
`src/lib/visibility.ts` の `serializeEvent()` がスコープ外のフィールドを
**キーごとレスポンスから取り除く**ため、グループ欄の内容は一般公開時に
そもそもクライアントへ送られません。「CSS で隠す」実装ではないので、
HTML やネットワークタブを覗いても出てきません。

### 3. 一般公開は二段階、しかも人間の手を必ず通る

イベントを作ると**一般公開禁止フラグ**が ON になります。

1. ロックを解除する（確認ダイアログで「公開される内容のプレビュー」を表示）
2. 一般公開を ON にする（もう一度プレビューと注意事項を表示）

そして、**ロックの解除は Web UI からしか行えません**。
API トークンにも MCP サーバーにも解除の手段は存在しないため、
AI エージェントが単独でイベントを一般公開してしまうことは起こりません。
エージェントができるのは「人がロックを外したイベントを公開する」ことだけです。

## 機能

- メール + パスワードによるサインアップ / ログイン
- イベントの作成・編集・削除（スコープ別3分割フォーム）
- カレンダー4ビュー: **月 / 週 / 日 / 一覧**
- グループの作成、招待リンクによる参加、権限管理（オーナー / 管理者 / メンバー）
- グループの一般公開カレンダー `/g/[slug]`（未ログインでも閲覧可）
- 公開イベントの検索 `/discover`
- 他人のイベントの取り込み
  - **参照インポート**: 元イベントに追従。編集不可。元が非公開に戻れば自動的に消える
  - **コピー**: 公開欄と日時だけを引き継いだ独立したイベントを作成
- 公開範囲の変更履歴（監査ログ）
- API トークンの発行・失効
- MCP サーバー

### コピーと再公開について

コピーで引き継がれるのは**公開欄と日時だけ**です。グループ欄・非公開欄は
取得 API のレスポンスに載っていないため、構造的にコピーできません。

コピーしたイベントの一般公開は可能ですが、次のガードレールがあります。

- コピーは必ず「自分のみ・ロック ON」から始まる
- コピー元がグループ限定だった場合、公開時に注意喚起ダイアログを表示する
- 詳細画面に引用元（「〇〇さんの予定から作成」）を常時表示する

## セットアップ

### 必要なもの

- Node.js 20 以上
- PostgreSQL（本番は Supabase、ローカルは任意の PostgreSQL）

### 手順

```bash
npm install
cp .env.example .env      # DATABASE_URL と AUTH_SECRET を設定
npx prisma migrate deploy # 初回は npx prisma migrate dev
npm run db:seed           # 動作確認用のサンプルデータ（任意）
npm run dev
```

`AUTH_SECRET` は `openssl rand -base64 32` で生成した値に置き換えてください。

### Supabase を使う場合

`.env` に Supabase の接続文字列を設定します。

```bash
# Connection Pooling (pgbouncer, port 6543) — アプリからの通常アクセス
DATABASE_URL="postgresql://postgres.<ref>:<password>@aws-0-<region>.pooler.supabase.com:6543/postgres?pgbouncer=true"
# Direct connection (port 5432) — マイグレーション用
DIRECT_URL="postgresql://postgres.<ref>:<password>@aws-0-<region>.pooler.supabase.com:5432/postgres"
```

認証は Auth.js が担当し、Supabase は PostgreSQL として使います。
可視性の強制はアプリ層の単一チョークポイント（`src/lib/visibility.ts`）で行っています。
多層防御として Supabase の RLS を後から追加できるよう、全テーブルに所有者 ID を持たせています。

### シードのログイン情報

| メールアドレス | パスワード | 役割 |
| --- | --- | --- |
| alice@example.com | password123 | 2つのグループのオーナー |
| bob@example.com | password123 | ファンクラブのメンバー |
| carol@example.com | password123 | 開発チームの管理者 |

## REST API

`/settings/tokens` でトークンを発行し、`Authorization: Bearer <token>` を付けて呼び出します。

```bash
curl -H "Authorization: Bearer cbx_xxx" http://localhost:3000/api/v1/events
```

| メソッド | パス | 必要スコープ |
| --- | --- | --- |
| GET | `/api/v1/me` | events:read |
| GET | `/api/v1/events?from=&to=` | events:read |
| POST | `/api/v1/events` | events:write |
| GET | `/api/v1/events/{id}` | events:read |
| PATCH | `/api/v1/events/{id}` | events:write |
| DELETE | `/api/v1/events/{id}` | events:write |
| POST | `/api/v1/events/{id}/publish` | events:publish |
| POST | `/api/v1/events/{id}/copy` | events:write |
| POST / DELETE | `/api/v1/events/{id}/subscribe` | events:write |
| GET | `/api/v1/groups` | groups:read |
| GET | `/api/v1/public/events` | 認証不要 |

レスポンスのフィールドは呼び出し元の閲覧権限に応じて変わります。
権限のないイベントは 404 を返します（403 だとイベントの存在自体が漏れるため）。

`POST /api/v1/events/{id}/publish` は、ロックが掛かったイベントに対して
`409 public_locked` を返します。**ロックを解除する API は存在しません。**

## MCP サーバー

```bash
cd mcp-server && npm install && npm run build
```

MCP クライアント（Claude Desktop / Claude Code など）の設定例:

```json
{
  "mcpServers": {
    "calender-box": {
      "command": "node",
      "args": ["/絶対パス/calender-box/mcp-server/dist/index.js"],
      "env": {
        "CALENDER_BOX_URL": "http://localhost:3000",
        "CALENDER_BOX_TOKEN": "cbx_xxx"
      }
    }
  }
}
```

提供ツール: `list_events` / `get_event` / `search_public_events` / `list_groups` /
`create_event` / `update_event` / `delete_event` / `publish_event` /
`copy_event` / `subscribe_event` / `unsubscribe_event`

各ツールの引数には「この欄は誰に見えるか」を説明として付けているので、
エージェントは秘密にしたい情報をグループ欄・非公開欄へ書き分けられます。
ロックが掛かったイベントに `publish_event` を実行すると、
「ロックの解除は持ち主が Web UI で行う必要がある」という明示的なエラーが返ります。

## テスト

```bash
npm run test        # Vitest: 可視性ロジックの網羅テスト (35件)
npm run test:e2e    # Playwright: 主要フローの E2E (8件)
npx tsx scripts/verify-api.ts   # API 経由の可視性検証 (33項目)
npm run build       # 型チェックとビルド
```

`npm run test:e2e` と `verify-api.ts` は、開発サーバーの起動とシード投入が前提です。
環境に用意された Chromium を使う場合は `CHROMIUM_PATH` を指定してください。

検証している主な内容:

- オーナー / グループメンバー / 非メンバー / 未ログイン × 3つの公開状態の全組み合わせ
- レスポンス JSON に `privateMemo` / `groupNote` の**キーが存在しない**こと
- ロック中は `events:publish` スコープを持っていても一般公開できないこと
- コピーにグループ欄・非公開欄が引き継がれないこと
- 購読したイベントが、元の公開取り下げに追従して消えること

## 構成

```
src/
  lib/visibility.ts   ← 可視性の唯一のチョークポイント。ここだけを守れば漏洩経路は塞げる
  lib/events.ts       ← イベントのユースケース（Web UI と API v1 が共有）
  lib/groups.ts       ← グループと招待
  lib/calendar.ts     ← 日付計算と4ビューのセル構築（Asia/Tokyo 固定）
  lib/api-tokens.ts   ← 個人アクセストークン（sha256 ハッシュのみ保存）
  app/                ← 画面と API v1
  components/         ← フォーム、カレンダー、公開操作ダイアログ
mcp-server/           ← MCP サーバー（API v1 のラッパー）
prisma/               ← スキーマ・マイグレーション・シード
```

## 今後の予定（MVP 対象外）

- 繰り返しイベント（RRULE）… スキーマに `recurrenceRule` の枠だけ確保済み
- 通知・リマインダー、iCal (.ics) のエクスポート / インポート
- 画像・添付ファイル、通報 / モデレーション
- 表示タイムゾーンの切り替え（現状は Asia/Tokyo 固定、保存は UTC）
- 多層防御としての Supabase RLS
