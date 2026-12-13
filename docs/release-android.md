# Android Google Play リリース準備

## ビルドツールと対象 API

- Android の `compileSdk` は API 37.2（minor API level 2）、`targetSdk` は API 37 を使う。API 37 のビルドには AGP 9.3.0 以上が必要で、リポジトリは AGP 9.5.3、Gradle wrapper 9.9.3、JDK 21、Kotlin 2.4.21 を使う。
- Compose は BOM 2026.11.01、Firebase Android SDK は Firebase BOM 35.2.0 で統一する。Crashlytics Gradle plugin は 3.0.8、依存ライセンス生成の Google OSS Licenses plugin は 0.13.0 を使う。

## ローカルビルドの前提

- Android の Gradle は build cache・configuration cache・daemon・parallel execution・file-system watching・tooling parallelism を有効にする。Kotlin は incremental compilation を有効にし、Gradle daemon の heap は 4GB を割り当てる。
- Kotlin の増分コンパイルキャッシュが壊れた場合は、`cd apps/android && ./gradlew clean assembleDebug` を一度実行して生成物を再構築する。通常の `just android build` は clean を実行せず、configuration cache と build cache の再利用を優先する。
- `just android build-release` は内部確認用 APK のため release lint（`lintVital`）を除外し、R8 縮小・resource shrinking・署名を実行する。upload key の署名環境変数がなければ `lightlistAllowDebugReleaseSigning=true` を明示して debug keystore で署名する。直接の `assembleRelease` / `bundleRelease` は署名環境変数がない場合に失敗する。Google Play 提出用の `just android bundle` は release lint を含む完全な release build とする。Crashlytics Gradle plugin は runtime が必要とする build ID を注入するため全 variant に適用し、mapping upload は upload key で署名する build だけで有効にする。

## 判断事項

### applicationId / package name

- Google Play に出す `applicationId` / package name は `com.lightlist.app` を正とする。
- 公開後の package name は実質変更不可。別 package name にしたい場合は、別アプリとして新規作成する前提になる。
- Firebase Android app、Play Console、deep link / app link の設定は `com.lightlist.app` に揃える。
- Gradle の `namespace`、Kotlin パッケージ、`applicationId` はいずれも `com.lightlist.app` に揃える。

### 無料 / 有料

- Play Console の無料 / 有料は、アプリのダウンロード自体に課金するかどうかの設定。
- Lightlist は無料アプリとして公開する前提。無料で公開した後にダウンロード有料へは変更できない。
- 無料のまま、後からサブスクリプションやアプリ内課金を追加することは可能。販売する場合は Google Play Billing を使う。
- サブスクリプション / アプリ内商品の product ID は作成後に変更・再利用できないため、命名は公開前に決める。

## あなたがやること

### 1. Play Console の初期設定

- Google Play Developer account を用意し、developer identity / contact information の確認を完了する（公開後も正確な状態で維持する）。
- Android Developer Verification の適用状況を Play Console で確認する。Google Play 配布アプリは Play の app signing key を使った自動登録の対象だが、公開前に package name `com.lightlist.app` が verified developer に紐付く状態を確認する。
- Play Console で新規アプリを作成する。package name は `com.lightlist.app`。
- アプリ名、既定言語、アプリ / ゲーム区分、無料 / 有料を決める。無料公開で開始する場合は後からダウンロード有料にできないことを確認する。
- 新規個人デベロッパーアカウントの場合は、production access 申請前に closed testing で 12 人以上の tester が 14 日間連続 opt-in している必要がある。

### 2. Play App Signing と upload key

- Play App Signing を有効化する。Google が保持する app signing key が配布 APK を署名し、手元の upload key は Play Console へのアップロード認証にだけ使う。
- upload key は `just android keystore-create` で作成する。既定では `~/.lightlist/android/upload-keystore.p12`（PKCS12、RSA 4096、有効期間 30 年、alias `upload`）を作り、ランダム生成したパスワードを login Keychain の service `com.lightlist.android.upload-key`（account は alias）へ保存する。既存の keystore または Keychain 項目がある場合は上書きせずに失敗する。
- keystore はリポジトリ外に置き、パスと alias だけを gitignore 対象の `apps/android/.env.local` に書く（`apps/android/.env.sample` をコピーして作る）。パスワードはファイルや shell 履歴に残さない。

- `just android bundle` / `just android verify` / `just android signing-report` は、環境変数に `LIGHTLIST_ANDROID_KEYSTORE_PASSWORD` がなければ Keychain から読み、`LIGHTLIST_ANDROID_KEY_PASSWORD` がなければ store password を使う（PKCS12 は両者が同じ）。シェルの環境変数は `.env.local` より優先する。Gradle を直接実行する場合は 4 つの `LIGHTLIST_ANDROID_*` を Gradle property または環境変数で渡す。
- keystore ファイルと Keychain のパスワード（`security find-generic-password -s com.lightlist.android.upload-key -a upload -w`）を、パスワードマネージャーなど別の安全な場所へバックアップする。紛失・漏洩時は Play Console の App integrity から upload key のリセットを依頼する（app signing key は影響を受けない）。
- `just android signing-report` で debug keystore と upload key の SHA-1 / SHA-256・有効期間を確認する。Play App Signing の app signing key の fingerprint は Play Console の App integrity でだけ確認できる。
- `just android bundle` は生成後に `just android verify` を実行し、AAB の署名証明書 SHA-256 が upload key と一致しなければ失敗する。

### 2.5 Google Play Developer API（自動アップロード）

- `just android upload` は Google Play Developer API で AAB を track へ送る（`apps/android/scripts/upload-play.mjs`、Node.js 標準モジュールのみ）。認証は service account の JSON key で行う。
- Google Cloud の任意の project で Google Play Android Developer API を有効にし、service account を作って JSON key を発行する。key はリポジトリ外（例 `~/.lightlist/android/play-service-account.json`、`chmod 600`）に置き、パスを `apps/android/.env.local` の `LIGHTLIST_PLAY_SERVICE_ACCOUNT` に書く。
- Play Console の Users and permissions で service account のメールアドレスを招待し、Lightlist に「テストトラックへのリリース」相当の権限を付ける（closed testing の `alpha` track を含む）。
- 新規アプリの最初の AAB は Play Console から手動でアップロードする（API はアプリの初回アップロードを受け付けない）。

### 3. Firebase 設定

- Firebase Android app の package name が `com.lightlist.app` であることを確認する。
- Play App Signing の app signing certificate fingerprint を Firebase Android app に追加する。必要に応じて upload certificate fingerprint も追加する。
- release 用 `google-services.json` を Firebase から取得し、`apps/android/app/src/release/google-services.json` に置く。package name が `com.lightlist.app` であることを確認する。

### 4. App Links / deep links

- `https://lightlist.app/sharecodes/?code=CODE` を release build で確認する。
- App Links の自動検証には `https://lightlist.app/.well-known/assetlinks.json` が必要。**Play App Signing certificate** の SHA-256 fingerprint を `apps/web/public/.well-known/assetlinks.json`（形式は [deployment.md](./deployment.md)）に書いて Web を配信する。upload key の fingerprint だけを書いてはいけない。direct install の署名も検証する場合は、その SHA-256 を `sha256_cert_fingerprints` に追加する。

- endpoint は redirect なしの JSON (`Content-Type: application/json`) を返す。デプロイ後、release build を端末へ入れて次を確認する。

```sh
curl -i https://lightlist.app/.well-known/assetlinks.json
adb shell pm verify-app-links --re-verify com.lightlist.app
adb shell pm get-app-links com.lightlist.app
```


### 5. 端末データと成果物

- Android 11 以下は `fullBackupContent`（`res/xml/backup_rules.xml`）、Android 12 以上は `dataExtractionRules`（`res/xml/data_extraction_rules.xml`）を使い、`cloud-backup` / `device-transfer` の全 domain を除外する。`allowBackup="false"` だけに依存しない。
- release は R8 と resource shrinking を有効にする。Firebase component registrar の keep rule は維持する。
- release APK は 16 KB page alignment を確認する。`zipalign` が PATH にない環境では Android SDK Build Tools のものを使う。

```sh
just android build-release
zipalign -c -P 16 -v 4 apps/android/app/build/outputs/apk/release/app-release.apk
```

### 6. Store listing

- アプリ名、短い説明、詳細説明、アプリアイコン、Feature Graphic、phone screenshots を用意する。
- カテゴリを選ぶ。サポート連絡先メール（`support@lightlist.app`）と Privacy Policy URL（`https://lightlist.app/privacy/`）を設定する。

### 7. App content

- Data safety を入力する。Crashlytics へ Firebase Auth の uid をユーザー ID として送るため、「ユーザー ID」（アプリの機能・分析、第三者共有なし）を申告に含める。iOS の Privacy Manifest も `NSPrivacyCollectedDataTypeUserID` を宣言する。
- Privacy Policy を公開 URL で提供する（PDF 不可、地域制限やログイン必須にしない）。store listing の developer / company / app name と整合する主体名を記載する。
- App access、Ads（現状なし）、Content rating questionnaire、Target audience を入力する。
- News / Government / Financial features など該当有無を確認する。
- Account deletion / data deletion を入力する。アプリ内の削除導線に加えて、アプリ外からアカウント削除をリクエストできる Web URL を用意し、Data safety form に入力する。URL はアプリ名または developer 名に紐づくページとし、削除依頼導線を明確に表示する。このページは `https://lightlist.app/account-deletion/`（英語は `/en/account-deletion/`）。
- 将来サブスクリプションを導入し、削除前に解約が必要なら、その手順を削除 Web ページと Privacy Policy に明記する。

### 8. Release build

- `apps/android/gradle.properties` の `LIGHTLIST_VERSION_CODE` を、Play Console にアップロード済みの値より大きくする。一時的な上書きは `-PLIGHTLIST_VERSION_CODE=<値>` を使う。
- `LIGHTLIST_VERSION_NAME` をユーザー向け表記として必要に応じて更新する。同じ表示バージョンのテストビルドを再アップロードする場合も、`LIGHTLIST_VERSION_CODE` は増やす。
- 確認コマンドを実行する。

```sh
just android check
just android build-release
just android bundle
```

- Google Play 提出用 AAB は `apps/android/app/build/outputs/bundle/release/app-release.aab`。
- `just android build-release` の APK は内部確認用で、Google Play 提出物ではない。

### 9. Test track → Production rollout

- 最初は internal testing track に AAB をアップロードする。2 回目以降は `just release`（版数の更新・bundle・upload を含む）か、`just android bump` → `just android bundle` → `just android upload` で closed testing track へ送る。Play Developer API での closed testing（既定の「クローズド テスト」）の track 名は `alpha`（`beta` は open testing、internal testing は `internal`）で、`just android upload <track> <status>` で track と `completed` / `draft` を指定できる。closed testing への `completed` は Google の審査後に tester へ届く。closed testing の tester は Google グループ `lightlistapp@googlegroups.com` で管理する。Play Console の公開の概要で「公開の管理」を有効にしている場合は、審査後に Play Console で公開操作が必要になる。一度も公開していない draft 状態のアプリは `completed` を受け付けないため `just android upload internal draft` で送り、Play Console で公開する。新規個人デベロッパーアカウントで production access が未解放の場合は、closed testing で 12 人以上の tester に 14 日間連続 opt-in してもらってから production access を申請する。
- Firebase Auth / Firestore / Crashlytics / Analytics、deep link、パスワードリセット、共有コードの未認証プレビューとログイン済み参加導線、主要言語、RTL、端末テーマ、tablet 幅を確認する。
  - `https://lightlist.app/sharecodes/?code=CODE`
- 問題がなければ production release を staged rollout で小さく公開する。Crashlytics、Play Console Android vitals、Firebase Analytics を確認し、段階的に rollout 率を上げる。

## 後から変更しづらいもの

- `applicationId` / package name: 実質変更不可。
- Play App Signing の app signing key: 自由な差し替え前提にしない。
- 無料アプリからダウンロード有料アプリへの変更: 不可。
- `versionCode`: 一度アップロードした値は再利用不可。
- サブスクリプション / アプリ内商品の product ID: 作成後に変更・再利用不可。
- developer account の国や支払い profile: 変更に制約や再確認が入るため、公開主体と住所・連絡先は最初に確認する。
- Privacy Policy / Data safety: 変更可能だが、実装と申告がズレると審査リスクが高い。
- アプリ名・ストア文言: 変更可能だが、審査・検索・ブランドへの影響がある。

## 参照

- Create and set up your app: https://support.google.com/googleplay/android-developer/answer/9859152
- Use Play App Signing: https://support.google.com/googleplay/android-developer/answer/9842756
- Upload your app to the Play Console: https://developer.android.com/studio/publish/upload-bundle
- Sign your app: https://developer.android.com/studio/publish/app-signing
- Set up your app's prices: https://support.google.com/googleplay/android-developer/answer/6334373
- Google Play Billing: https://developer.android.com/google/play/billing
- Data safety: https://support.google.com/googleplay/android-developer/answer/10787469
- App account deletion requirements: https://support.google.com/googleplay/android-developer/answer/13327111
- App testing requirements for new personal developer accounts: https://support.google.com/googleplay/android-developer/answer/14151465
- User Data policy: https://support.google.com/googleplay/android-developer/answer/10144311
