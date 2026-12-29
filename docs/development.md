# 開発環境と依存の安全性

## 必須ツール

| 対象 | ローカル Node.js | npm |
| --- | --- | --- |
| Web | `apps/web/.node-version` の 24.22.3 | 12.2.2 |
| 通知 Functions | `firebase/functions/.node-version` の 22.23.5 | 12.2.2 |
| 課金停止 Functions | `firebase/functions-billing/.node-version` の 22.23.5 | 12.2.2 |

依存はリポジトリルートの `just setup` で入れる（fnm があれば各ディレクトリの Node.js で `npm ci` を実行する）。個別に入れるときは、各ディレクトリで Node.js を切り替えてから `npm ci` を実行する。fnm を使う場合は `fnm use --install-if-missing` で `.node-version` を適用し、必要なら選択した Node.js に `npm install --global npm@12.2.2` で npm を導入する。

`devEngines` は `npm install` / `npm ci` / `npm run` の実行前に Node.js と npm を検証する。Web は Node.js `^24.22.3 || >=26.0.0`、Functions は major の `22` だけを指定し（Cloud Build の Node.js 22 の patch 版は選べず、ローカルより古いことがあるため。2026-11 に 22.23.4 で `EBADDEVENGINES` になった）、npm は 12.2.2 に固定する。Functions の配信 runtime は Node.js 22 とし、Cloud Build にも `engines.npm` で npm 12.2.2 を指定する。

## install script

3つの Node.js プロジェクトで `.npmrc` の `strict-allow-scripts=true` を有効にする。依存パッケージの install script は `package.json` の `allowScripts` に完全バージョン付きで承認し、未確認の script があればインストールを停止する。

依存を更新するときは `npm install --ignore-scripts` で script を実行せずに依存と lockfile を更新し、script と配布元を確認したパッケージだけ `npm approve-scripts <pkg>` で承認する。`npm approve-scripts --allow-scripts-pending` で未承認がないことを確認して `npm ci` を実行する。一括承認や `--dangerously-allow-all-scripts` で回避しない。

## ローカル起動

リポジトリルートの `just dev` で、手元の状態をまとめて動かす。`just firebase deploy dev` で Rules・indexes・Functions を dev へ反映した後、Web の dev server（`apps/web/.env.development.local` の `lightlist-dev`）、MCP の Functions emulator（`http://127.0.0.1:5001/lightlist-dev/asia-northeast1/mcp`）、Functions の `tsc --watch` を同時に起動し、Ctrl-C でまとめて止める。Firestore / Auth は emulator ではなく dev の実プロジェクトを使い、prod には接続しない。iOS / Android の Debug ビルドも同じ dev とローカルの MCP URL を使う。詳細は [api.md](./api.md)。

Web の dev server（`just web dev`。`just dev` からも起動される）は全ネットワークインターフェースで待ち受け、同じネットワークの別端末から `http://<マシンの IP>:5173` で開ける。localhost 以外の http は secure context にならない。`crypto.subtle` / `crypto.randomUUID` が使えない環境では `model.ts` の代替実装を使うため、タスクリストの購読とタスクの追加は動くが、service worker を使う機能（通知・オフライン起動）は動かない。

## ロゴとアプリアイコン

ロゴは正円で、正本は `shared/assets/brand/logo.svg`。Web は同じ SVG を `apps/web/public/brand/logo.svg` に置く。iOS の `BrandLogo` と Android の `brand_logo.xml` は、ライト・ダークともに正本と同じ大きさの円・グラデーションを使う。

ホーム画面用の PNG は、白い正方形の中央に正本の SVG を辺の 70% の大きさで配置する。Web の PWA・Apple touch icon、iOS の AppIcon、Android の従来型ランチャー（`mipmap-*/ic_launcher*.png`）で同じ余白を使う。512 px 版の `shared/assets/brand/maskable-512.png` はすでにこの余白を含む。Android の adaptive icon は 108dp の中央 72dp だけが見えるため、前景（`ic_launcher_foreground.png`）は `maskable-512.png` をさらに 70% に縮小し、単色版は adaptive icon 側の `inset` で縮めて、見える大きさを iOS に揃える。

## ローカル検証

リポジトリルートから実行する（各ディレクトリ内では module 名を省いて `just check` などと実行できる）。web / firebase の recipe は fnm があれば各ディレクトリの `.node-version` へ自動で切り替える。fnm のない環境では、対象に対応する Node.js / npm を選択して実行する。

| コマンド | 検証対象 |
| --- | --- |
| `just web check` | locale・license 生成、lint、アプリ・Vite 設定の型チェック、未使用コード、production build |
| `just ios check` | swift-format lint、simulator 向け Debug / Release build |
| `just android check` | Android lint、debug APK build |
| `just firebase check` | 通知 Functions と課金停止 Functions の TypeScript build |
| `just check` | 上の 4 つを順に実行 |
| `just test` | 全モジュールの自動テスト（[testing.md](./testing.md)）。個別には `just web test` など |
| `just web audit` / `just firebase audit` | Web（開発用依存を含む）と両 Functions の npm 監査 |
| `just ios audit` / `just android audit` | iOS の SwiftPM、Android の Maven 依存の OSV 照合 |
| `just audit` | 上の 4 つをすべて実行し、1 つでも失敗すれば非ゼロで終了 |

Web の整形は `just web format` を使う。生成された locale・license とローカル agent 設定は整形対象から除外する。

`apps/web` の `npm run lint` / `npm run build` を直接実行しても同じ検証になる。CI 品質ゲートは設けず、変更対象のローカル検証を必須とする。`just release` は `just test` が通らなければ配信しない。

## 脆弱性の判定

`just release` は Web / Functions の npm 監査と native の OSV 照合（`just audit`）が非ゼロで終了すると止まる。実行環境では対象外と判断できる advisory（Web の Firestore が依存する Node.js 専用の `@grpc/grpc-js` など）でも監査出力から隠さず、依存の更新で解消してからリリースする。Firestore 本体の指定を `overrides` で変更したり、`npm audit fix --force` で Firebase を降格させたりしない。

3つの Node.js プロジェクトは上流が未対応の推移依存の脆弱性を解消するため、必要なパッケージ（Web の `package.json` の `@grpc/grpc-js` / `glob` / `minimatch` / `tar` / `ws`、Functions の `glob` / `minimatch` など）を `overrides` で修正版へ引き上げる。Functions では `@google-cloud/firestore-api` 配下の `gaxios` が `rimraf` → `glob` を実行時依存に含むため、非 force の `npm audit fix` でも `google-gax` / `gcp-metadata` が降格される。lockfile の差分で降格がないことを確認し、降格する場合は `overrides` で解消する。

iOS は `Package.resolved` の固定版、Android は Gradle の `releaseRuntimeClasspath` で実際に解決された全 Maven 座標・版を OSV API で照合する（`just ios audit` / `just android audit`）。BOM 管理・推移依存も含むが、native binary の内部依存までは監査した結果として扱わない。
