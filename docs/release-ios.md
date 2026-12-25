# iOS App Store リリース準備

## ビルドツール

- `Lightlist.xcodeproj` は Xcode 27.2 と XcodeGen 2.46.0 で `apps/ios/project.yml` から生成する。Swift 6 language mode、MainActor デフォルト分離 + Approachable Concurrency、Firebase Apple SDK 13.2.0、LicensePlist 3.28.3 を使う。Debug は incremental compilation・単一 active architecture・dwarf、Release は whole-module compilation・全 architecture・dSYM を使い分ける。CLI の Simulator 用 `just ios build` / `just ios build-release` は Apple Silicon の arm64 のみを対象にし、`just ios build` / `just ios build-release` / `just ios archive` は index store を無効化する。これらのコマンドは `-showBuildTimingSummary` でビルド計測も出力する。Debug では Crashlytics の dSYM upload を実行しない。依存パッケージ解決と build tool plugin の実行を含め、提出物の生成前に `just ios build` または `just ios archive` を実行する。
- iOS のカスタム配色は `Lightlist/Resources/Assets.xcassets/AppPalette*.colorset` の Light/Dark named color（`AppPalettePageBackground` / `AppPaletteCardSurface` / `AppPaletteMutedText`）と `nonisolated` な動的カラー補助関数を正とする。MainActor 隔離されたコードから `UIColor` の dynamic provider クロージャを生成しない。

## 判断事項

### bundle identifier

- bundle identifier は `app.lightlist.ios` を正とする。
- 一度 App Store Connect でアプリに紐づけた bundle identifier は実質変更不可。変更したい場合は別アプリとして新規作成する前提になる。
- Firebase iOS app、App Store Connect、Universal Links の設定は `app.lightlist.ios` に揃える。

### 対応デバイスと言語

- `TARGETED_DEVICE_FAMILY` は `1,2`（iPhone + iPad）。iPad 対応として提出するため、App Store Connect には iPad 用スクリーンショットも必要。
- 画面の向きは `project.yml` の `info:` で宣言する。iPad は 4 方向すべて（`UISupportedInterfaceOrientations~ipad`。マルチタスク対応の要件で、欠けると App Store Connect がアップロードを拒否する）、iPhone は上下逆さを除く 3 方向。
- 対応言語は `project.yml` の `info:`（`Lightlist/Info.plist` へ生成、commit しない）の `CFBundleLocalizations` で宣言する: `ja` / `en` / `es` / `de` / `fr` / `ko` / `zh-Hans` / `hi` / `ar` / `pt-BR` / `id`。development region は `ja`。

### 暗号化輸出規制 / プライバシー

- `ITSAppUsesNonExemptEncryption: NO` を Info.plist で申告済み（標準 HTTPS のみ）。提出ごとの輸出コンプライアンス質問は不要。
- Privacy Manifest は `Lightlist/Resources/PrivacyInfo.xcprivacy` を正とする（メールアドレス、ユーザー ID（Crashlytics の user ID に Firebase Auth の uid を設定するため）、その他のユーザーコンテンツ（タスク・リスト名・リマインダーを uid に紐付けて保存するため）、クラッシュデータ、その他の診断データ、Product Interaction、UserDefaults API、SystemBootTime API、トラッキングなし）。Crashlytics へ送る例外の説明は固定文言に限り、メールアドレス・タスク本文・例外理由を含めない。
- App Store Connect の「App のプライバシー」回答は `PrivacyInfo.xcprivacy` と整合させる。

## あなたがやること

### 1. Apple Developer / App Store Connect の初期設定

- Apple Developer Program に登録する。
- Team ID（`W4K4GKP248`）は `apps/ios/Justfile` の既定値で、別の Team で署名するときだけ `apps/ios/.env.local` の `LIGHTLIST_IOS_TEAM_ID` で上書きする。
- App Store Connect で新規 App を作成する。bundle ID は `app.lightlist.ios`、プラットフォームは iOS。
- App 名、プライマリ言語、SKU を決める。価格は無料で開始する想定。

### 2. 署名と証明書

- automatic signing（`CODE_SIGN_STYLE=Automatic` + `-allowProvisioningUpdates`）を使い、Apple Distribution 証明書と App Store 用 provisioning profile は Xcode に作成・更新させる。証明書や profile の手動作成・リポジトリ保存はしない（`*.p12` / `*.cer` / `*.mobileprovision` / `*.p8` は gitignore 対象）。
- Team ID と App Store Connect API key の識別子は gitignore 対象の `apps/ios/.env.local` に書く（`apps/ios/.env.sample` をコピーして作る）。シェルの環境変数は `.env.local` より優先する。Team ID は Apple Developer の Account > Membership details で確認でき、秘密情報ではない。
- `just release` / `just ios upload` は TestFlight への配布に App Store Connect API を使うため API key が必須（archive だけなら Xcode の Apple ID ログインでもよい）。App Store Connect の Users and Access > Integrations で Team key（署名資産の作成と TestFlight の管理ができる Admin 権限）を発行し、`.p8` をリポジトリ外（既定 `~/.appstoreconnect/private_keys/`）に置く。`.p8` は再ダウンロードできないため別の安全な場所にもバックアップする。`LIGHTLIST_ASC_KEY_ID` を設定すると `just ios archive` / `just ios upload` の `xcodebuild` に `-authenticationKeyPath` / `-authenticationKeyID` / `-authenticationKeyIssuerID` を渡し、Xcode へのログインなしで署名資産を取得する。
- API key を使わない場合は、App Store Connect へアクセスできる Apple ID を Xcode の Accounts へログインしておく。
- `just ios signing-report` で Team ID・API key のパス・手元の code signing identity・`app.lightlist.ios` の provisioning profile と有効期限を確認する。

### 3. Firebase 設定

- Firebase iOS app の bundle ID が `app.lightlist.ios` であることを確認する。
- release 用 `GoogleService-Info.plist` を Firebase から取得し、`apps/ios/Lightlist/Resources/Firebase/Release/GoogleService-Info.plist` に置く（gitignore 対象）。

### 4. Universal Links / deep links

- associated domains は `applinks:lightlist.app`（`Lightlist/Lightlist.entitlements`）。
- Universal Links を有効にするには `https://lightlist.app/.well-known/apple-app-site-association` を配置する（Content-Type: `application/json`、リダイレクトなし）。中身は `apps/web/public/.well-known/apple-app-site-association`（形式は [deployment.md](./deployment.md)）で、`appIDs` の Team ID を `LIGHTLIST_IOS_TEAM_ID` と揃える。

- 共有リンクは `https://lightlist.app/sharecodes/?code=CODE` の 1 形式だけで、custom scheme は持たない。
- AASA 未配置でも審査はブロックされない（https リンクは Web へフォールバックする）。

### 5. App Store 提出物の生成

- `MARKETING_VERSION`（ユーザー向け版数）と `CURRENT_PROJECT_VERSION`（ビルド番号）は `apps/ios/project.yml` で管理する。アップロードごとに `CURRENT_PROJECT_VERSION` を上げる（`just release` は `just ios bump` で自動で上げる）。

```sh
just ios archive
just ios upload
```

- `just ios archive` は `build-archive/` を作り直し、`ExportOptions.plist` に Team ID を入れた export 設定で archive と IPA export を行う。出力 IPA は `apps/ios/build-archive/export/Lightlist.ipa`。
- `just ios archive` は最後に `just ios verify` を実行し、Apple Distribution 証明書での署名・TeamIdentifier・`get-task-allow` が無効・`aps-environment` が `production`（entitlements は `development` を書き、配布用 export で Xcode が置き換える）・`applinks:lightlist.app` の entitlement・App Store 用 profile（登録端末なし）・同梱 `GoogleService-Info.plist` の `BUNDLE_ID` を検証する。profile の有効期限、版数、Firebase project ID も表示する。
- `just ios upload` は同じ archive を `destination=upload` で export して App Store Connect へ直接アップロードし、続けて `just ios testflight` を実行する。
- `just ios testflight` は `apps/ios/scripts/testflight.mjs`（Node.js 標準モジュールのみ）で App Store Connect API を呼び、archive の版数・ビルド番号のビルドが `VALID` になるまで最大 90 分待ってから、`apps/ios/.env.local` の `LIGHTLIST_TESTFLIGHT_GROUPS`（グループ名のカンマ区切り）の各グループへ追加する。自動配布（全ビルドへのアクセス）が有効な内部グループは追加を省く。外部グループを含む場合は、What to Test が空なら既定文を入れ（ローカライズがなければ `ja` を作る）、Beta App Review へ提出する（提出済みなら状態の表示だけ）。アップロード済みで配布だけが失敗したときは単独で再実行できる。
- export 設定の正本は `apps/ios/ExportOptions.plist`（method `app-store-connect`、automatic signing、dSYM upload あり）。
- Debug / Release の build は `Copy Firebase Config` script で `GoogleService-Info.plist` の存在と `BUNDLE_ID` が `PRODUCT_BUNDLE_IDENTIFIER` と一致することを確認し、不一致なら失敗する。

### 6. Store listing

- App 名・サブタイトル・説明文・キーワードを用意する。
- iPhone 6.9 インチスクリーンショットは `apps/ios/screenshots/app-store/iphone-6.9`（生成は `just screenshots ios`）。
- iPad 13 インチスクリーンショットは iPad 実画面の元画像を追加してから生成する（未整備）。
- サポート URL は `https://lightlist.app/support/`、Privacy Policy URL は `https://lightlist.app/privacy/` を設定する（ローカライズごとに `/en/support/` など言語別 URL を使える）。利用規約は `https://lightlist.app/terms/`。
- カテゴリ（Productivity 想定）と年齢区分質問票を完了する。

### 7. App Review 対応

- アプリ内アカウント作成があるため、App Review に動作確認用のデモアカウント（メール + パスワード）を提供する。
- アカウント削除導線はアプリ内 Settings に実装済み（App Store 必須要件）。
- 共有コードの未認証プレビュー閲覧と、認証済み membership 保持者だけが編集できる権限モデルを Review Notes に記載すると審査がスムーズ。

### 8. TestFlight → 公開

- 開発中の実機確認もケーブル接続（`just ios device <UDID>`）ではなく TestFlight 内部テストで配る。App Store Connect の TestFlight > Internal Testing でグループを作って自分を追加し、`LIGHTLIST_TESTFLIGHT_GROUPS` に含めると、`just ios upload` の処理完了後（審査なし）に端末の TestFlight アプリから入れられる。
- 外部テスター向けには TestFlight > External Testing でグループを作ってテスターを招待し、`LIGHTLIST_TESTFLIGHT_GROUPS` に含める。初回だけ App Store Connect の TestFlight > Test Information（ベータ版の説明・フィードバック用メール・連絡先・審査用のサインイン情報）を入力しておく（未入力だと Beta App Review への提出が失敗する）。外部配布は Beta App Review の承認後にテスターへ届き、同じ版数の 2 回目以降のビルドは審査が省略されることがある。
- 外部グループは「外部テスター」で、公開リンクを有効にしている。TestFlight の招待は 1 通を 1 人の Apple ID が受ける前提のため、Google グループ（`lightlistapp@googlegroups.com`。Android の closed testing と同じ）のアドレスはテスターに登録せず、公開リンクをグループへ投稿して各自に参加してもらう。審査用のデモアカウントは用意せず（アプリ内でメール認証なしに登録できる）、Review Notes に登録方法を書いている。Ad Hoc 配布は端末 UDID の登録と IPA の HTTPS 配信が必要になるため使わない。TestFlight のビルドは Release 構成のため本番の Firebase project に接続する。
- まず TestFlight 内部テストに配布し、Firebase Auth / Firestore / Crashlytics / Analytics、deep link、パスワードリセット、主要言語、RTL、iPad 幅を確認する。
- 問題がなければ審査へ提出し、公開方法（自動 / 手動 / 段階的リリース）を選ぶ。

## 後から変更しづらいもの

- bundle identifier: 実質変更不可。
- SKU: 作成後変更不可。
- 無料から有料への変更: 可能だが既存ユーザー影響があるため最初に決める。
- `CFBundleShortVersionString` / build number: 一度アップロードした組は再利用不可。
- App 名: 変更可能だが他アプリと重複不可で、審査対象。

## 参照

- App Store Connect Help: https://developer.apple.com/help/app-store-connect/
- App Review Guidelines: https://developer.apple.com/app-store/review/guidelines/
- Privacy Manifest: https://developer.apple.com/documentation/bundleresources/privacy-manifest-files
- Supporting associated domains: https://developer.apple.com/documentation/xcode/supporting-associated-domains
- Account deletion requirement: https://developer.apple.com/support/offering-account-deletion-in-your-app/
- Export compliance: https://developer.apple.com/documentation/security/complying-with-encryption-export-regulations
