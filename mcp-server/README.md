# カレンダーボックス MCP サーバー

カレンダーボックスの REST API v1 を MCP ツールとして公開する stdio サーバーです。

## セットアップ

```bash
npm install
npm run build
```

Web UI の `/settings/tokens` でトークンを発行してください。

## 設定例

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

| 環境変数 | 説明 |
| --- | --- |
| `CALENDER_BOX_URL` | アプリの URL（既定: `http://localhost:3000`） |
| `CALENDER_BOX_TOKEN` | 個人アクセストークン（必須） |

## ツール

| ツール | 必要スコープ |
| --- | --- |
| `list_events` | events:read |
| `get_event` | events:read |
| `search_public_events` | events:read |
| `list_groups` | groups:read |
| `create_event` | events:write |
| `update_event` | events:write |
| `delete_event` | events:write |
| `publish_event` | events:publish |
| `copy_event` | events:write |
| `subscribe_event` / `unsubscribe_event` | events:write |

## 一般公開についての制約

`publish_event` が成功するのは、**イベントの持ち主が Web UI で
「一般公開禁止フラグ」を解除済み**の場合だけです。

ロックの解除ツールはこのサーバーに存在しません。誤公開を防ぐための
意図的な設計で、エージェントが単独でイベントを一般公開することはできません。
ロック中に呼ぶと、その旨を説明するエラーが返ります。

`create_event` / `copy_event` で作られるイベントは、必ず
「自分のみ・ロック ON」の状態から始まります。

## 欄の書き分け

各ツールの引数には、その欄が誰に見えるかを説明として付けています。

- `publicTitle` / `publicDescription` / `publicLocation` … 一般公開すると誰でも
- `groupNote` / `groupLocation` … 共有先グループのメンバーまで（一般公開しても外に出ない）
- `privateMemo` … 本人のみ

外に出したくない情報はグループ欄か非公開欄に書いてください。
