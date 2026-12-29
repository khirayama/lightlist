# 自動テスト

`just release` は配信物を作る前に `just test` を実行し、1 件でも失敗すれば何も配信せずに止まる。テストは emulator と専用端末だけで動き、dev / prod の Firebase、普段使いの端末・simulator には触れない。

## コマンド

| コマンド | 内容 |
| --- | --- |
| `just test` | 下の 4 つを順に実行 |
| `just web test` | `unit` と `e2e` |
| `just web unit` | 入力解析・並び順・保存差分・繰り返し規則・Worker・全言語の文言 |
| `just web e2e [名前]` | production build を実際の Worker と `_headers`（CSP）で配信し、Chrome で操作する。引数でテスト名を絞る |
| `just firebase test` | Firestore Rules の許可 / 拒否、Functions の trigger・通知・リマインダー配信・MCP |
| `just ios test [機種]` | 共通ベクタと、simulator でのログイン → 追加 → 完了 → 再起動、リマインダーの日付選択で月カレンダーが見切れないこと、タスクの操作 sheet を閉じてからリマインダーの sheet が開くこと、アプリ内での新規登録と退会、キーボードでの候補の選択と本文の編集 |
| `just android test` | 共通ベクタと、同じ画面操作（操作 sheet からのリマインダーを除く）、キーボードでの候補・本文の編集・並び替えとフォーカスの復帰、カレンダーで完了した行の位置。R8 を通した release build の起動 |

必要なもの: `firebase` CLI、Java（Firestore emulator）、Google Chrome、Xcode の simulator、Android SDK。Android の端末は Gradle Managed Devices が作り、初回だけ system image を取得する。

## 共通ベクタ

`shared/test-vectors/` は、複数の実装に複製している規則（`AGENTS.md`）の入力と期待値で、Web / iOS / Android / Functions のテストが同じファイルを読む。規則を変えるときは先にベクタを変え、全プラットフォームのテストを通す。

- `model.json`: ID・日付・共有コード・memberKey・全言語の入力解析・`order` の割り当て・入力候補。手で編集する。
- `reminders.json`: 繰り返しの通知日、時間帯・夏時間を含む次回時刻、新規作成の初期日時。手で編集する。
- `task-orders.json`: 並び替えの組み合わせ。Web の実装（正本）から生成する。並び順の仕様を変えたときだけ `cd apps/web && node tests/unit/order-vectors.ts` で作り直し、差分を確認する。

## 構成と制約

- emulator の設定は `firebase/firebase.test.json`。`demo-` で始まる project ID を使い、実在の project へ接続できないようにする。port は開発用の emulator と分ける。
- E2E はアプリに test 用の分岐を入れない。`apps/web/tests/e2e/run.ts` が Chrome の名前解決を差し替え、Firebase への通信だけを emulator へ中継し、ほかの外部通信は遮断する。CSP 違反と未処理の例外は、操作が成功しても失敗にする。失敗時の画面は `apps/web/.cloudflare/e2e-failures/` に残る。
- iOS は Debug build だけが環境変数 `LIGHTLIST_EMULATOR_HOST` を読んで emulator へ接続する。テストごとに simulator を作り、終わったら消す。UI テストのタップは、要素が押せる状態になるまで待つ `tap(_:)` を通す（iOS のパスワード保存の確認は表示まで 10 秒以上かかることがあり、消える途中のタップは届かない）。
- Android の debug build は emulator のホスト `10.0.2.2` への http だけを許可する。テストの process が落ちても Gradle は成功で終わることがあるため、`just android test` は結果ファイルの件数を確かめる。テストを増減したら `Justfile` の期待件数も変える。
- リマインダーの配信（`deliverReminders`）は emulator の schedule では動かないため、関数を直接呼ぶ。FCM への送信だけを差し替える。

## テストで確かめていないこと

- 実機への push 通知の到達、Universal Links / App Links の OS による検証、ストアの審査。
- 本番の環境変数・secret・indexes の内容（`preflight` と `just verify-release` が一部を確認する）。
- 見た目の崩れ、iOS / Android の共有・リマインダー（日付選択の表示を除く）・設定画面（退会を除く）の操作。iOS の Release build は作成だけを確認する。
