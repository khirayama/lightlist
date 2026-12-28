# Lightlist

シンプルな共有タスクリストアプリ。個人・家族・小チーム向け。

## 構成

| パス           | 説明                                                         |
| -------------- | ------------------------------------------------------------ |
| `apps/web`     | Vite multi-page app + React + TypeScript + 通常 CSS          |
| `apps/ios`     | SwiftUI（iOS 17+）                                           |
| `apps/android` | Kotlin + Jetpack Compose                                     |
| `firebase`     | Firestore Rules と Functions（通知・共有プレビュー・MCP・課金停止） |
| `shared`       | 3 プラットフォーム共通の locale・ライセンス・ブランド資産    |

## 前提

- Web: Node.js 24.22.3、npm 12.2.2
- Functions: Node.js 22、npm 12.2.2
- 対象ディレクトリの `.node-version` に合わせる（fnm があれば `just` が自動で切り替える）。手順は [docs/development.md](./docs/development.md)。

## セットアップ

```bash
just setup            # Web と Functions の依存を lockfile どおりに npm ci
cd apps/web && cp .env.production.sample .env.development.local  # lightlist-dev の値に書き換える
```

Web の env は Firebase の Web アプリ設定（`VITE_FIREBASE_*`）と Web Push の `VITE_FIREBASE_VAPID_KEY` だけ。dev は `.env.development.local`、本番は `.env.production.local` に置く。

## 主なコマンド

```bash
just                  # recipe の一覧（module ごと）
just dev              # dev の Firebase へ配信し、Web と Functions（watch + MCP emulator）を起動
just ios              # simulator 向けに build して起動（just android も同様）
just web check        # module ごとのローカル検証（ios / android / firebase も同じ形）
just release          # 全部を本番へ: Firebase → Web → TestFlight / Play closed testing（版数は自動で +1）
```

## ドキュメント

- [`docs/README.md`](./docs/README.md) - ドメイン仕様・必須設定・制約
- [`AGENTS.md`](./AGENTS.md) - 開発ガイドライン
