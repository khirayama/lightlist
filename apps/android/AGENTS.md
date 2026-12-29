# Android（apps/android）

ルートの `AGENTS.md` を前提に、Android 固有の規則と落とし穴をまとめる。提出手順は `docs/release-android.md`。

## ビルド・設定

- ソースは `app/src/main/java/com/lightlist/app/` にドメイン別のファイルで置き、名前は Web のモジュールと対応させる（`Model` / `I18n` / `Firebase` / `Sync` / `State` / `UI` / `Routes` / `Reminders` / `TaskList` / `Calendar` / `Auth` / `Settings` / `AppShell`、entry は `MainActivity.kt`、FCM は `NotificationService.kt`）。ファイルをまたいで使う宣言に `private` を付けない（トップレベルの `private` はファイル単位）。

- Firebase 設定は variant ごとに分ける: debug は `app/google-services.json`、release は `app/src/release/google-services.json`（package 名 `com.lightlist.app`）。Firebase BoM は v34 以降で、`firebase-*-ktx` ではなく main module を使う。
- `buildFeatures.buildConfig = true` を維持する（analytics helper と URL の切り替えが `BuildConfig.DEBUG` を参照する）。URL などの固定値は `BuildConfig` field や Gradle property にせず Kotlin の定数で持つ。
- release は `isMinifyEnabled = true`・`allowBackup = false`。Firestore の読み取りは map から手で record へ変換し（`taskListRecordFromMap` / `settingsRecordFromMap`）、`toObject()` のリフレクション変換を使わない。そのため R8 の keep（`proguard-rules.pro`）は Firebase component registrar の no-arg constructor だけでよい。
- ライセンス表示は従来版 Activity を含む `play-services-oss-licenses:17.2.2` に固定する（17.4.0 以降は Compose 依存が本体の Compose BOM と競合する）。従来版の古い AppCompat を置き換えるため `androidx.appcompat:appcompat:1.8.0` を直接依存に含め、OSS licenses plugin は全 variant に適用する。
- Crashlytics Gradle plugin は SDK の初期化に必要な build ID を注入するため全 variant に適用し、mapping の upload だけを upload key で署名する build で有効にする。
- `androidx.profileinstaller` で library baseline profile を適用し、アプリ独自の Baseline Profile は `:baselineprofile`（`BaselineProfileGenerator`）で生成して `app/src/release/generated/baselineProfiles/` に commit する。生成は `ANDROID_SERIAL=<端末> just android baseline-profile`（instrumentation がアプリを入れ直してログインを消すため、ログイン済みのデモ端末を対象にしない）。ログイン後の画面は `.env.local` の `LIGHTLIST_BASELINE_EMAIL` / `LIGHTLIST_BASELINE_PASSWORD`（dev のテスト用アカウント）があるときだけ辿る。release の署名は生成時だけ `lightlistAllowDebugReleaseSigning` で debug 鍵にする。画面構成や起動経路を大きく変えたら生成し直す。
- `settings.gradle.kts` を変えたら configuration cache を消してから build する。
- 版数は `gradle.properties` の `LIGHTLIST_VERSION_CODE` / `LIGHTLIST_VERSION_NAME`。Play Console のアップロード済みの値より大きくしてから（`just android bump`）`just android bundle` する。upload key はリポジトリ外（`just android keystore-create`）に置き、パスワードは環境変数か login Keychain から渡してファイルに書かない。
- launcher icon は `shared/assets/brand/maskable-512.png` を 70% に縮小した素材から生成する（themed icon は単色 vector）。

## UI 部品・テーマ

- dynamic color を使わず、`UI.kt` の `LightColorScheme` / `DarkColorScheme` を明示定義する（`surfaceContainer*` も指定する）。起動 window theme は `values/themes.xml` / `values-night/themes.xml`。`res/values/colors.xml` のテンプレート色を復活させない。
- 共通部品は `UI.kt` にあり、画面ごとに独自スタイルを作らない: `AppButton` / `AppIconButton` / `AppTextField` / `AppSelectField` / `AppFieldLabel` / `AppAlert` / `AppSwitch` / `AppListDot` / `AppColorPicker` / `AppDialog` / `AppConfirmDialog` / `AppOptionDialog`（単一選択は `RadioButton` + `selectable(role = Role.RadioButton)` + `selectableGroup()`）/ `AppSheet` / `AppSheetHeader` / `AppMonthCalendar` / `DetailScreenScaffold`。押下表現は Material の ripple に任せて独自の scale を重ねない。Material の `DatePicker` は使わない。
- シートは `AppSheet` だけで出す（640dp 未満は `ModalBottomSheet`、以上は中央の `Dialog`。リスト作成・参加・編集・共有・タスク・リマインダー編集もすべて `AppSheet` + `AppSheetHeader` + スクロール可能本文 + 下部固定プライマリボタンに統一）。`ModalBottomSheet` は既定の `contentWindowInsets`（status bar を含む）だと背の高い content が全画面へ広がるため、`contentWindowInsets = { WindowInsets(0) }` を渡し、content 側で `navigationBarsPadding()` + `imePadding()` と最大高を指定する。`AppDialog` は確認ダイアログと時刻選択・選択肢・API トークンのみに限定する。
- `AppDialog` は `usePlatformDefaultWidth = false` + 最大幅で組む（既定の幅だと `footerStart` の文言が切れる）。
- 背景色付きの詳細と共有プレビューは `TaskListColorScope`（`LightColorScheme` の `MaterialTheme`）で包み、そこから開く `AppDialog` / `AppSheet` / `DropdownMenu` などの popup は `AppThemeScope` でアプリのテーマに戻す。compact は `ColoredSystemBarsEffect` でシステムバーのアイコンを暗色にする。`DetailScreenScaffold` に配色外の `containerColor` を渡すときは `contentColor` を `onBackground` で明示する（省略すると黒になり dark で読めない）。
- 詳細の `HorizontalPager` は `DetailScreenScaffold(contentBehindTopBar = true)` で画面全体に広げ、各ページが自分の背景色を描く。各ページは `safeDrawing` 上端 + ヘッダー高 + インジケータ行（`indicatorContentInset`）を自分で確保し、タスクがインジケータの下へスクロールしないようにする。インジケータは `currentPage + currentPageOffsetFraction` を draw phase で読み、再コンポーズを起こさない。
- `HorizontalPager` の件数・`key`・ページ本文は同じ `rememberUpdatedState` から読む。`key` ラムダが値を捕捉していると、表示中にリストが増えたとき新しい件数で古い配列を引いて `IndexOutOfBoundsException` で落ちる。
- アイコンは `material-icons-core` にあるものは `Icons.*`、ないものは `res/drawable/ic_*.xml` を `ImageVector.vectorResource` で読む（`material-icons-extended` は追加しない）。向きのあるアイコンは RTL で反転させる（`Icons.AutoMirrored` または vector の `autoMirrored`）。
- 上部クロームは `WindowInsets.safeDrawing` を外側コンテナで確保し、戻るボタンやタイトルの固定高さと inset を共有しない。
- task row の幾何は `TaskListDetailMetrics` に集約し、個別の `offset` で位置を合わせない。本文系テキストは共通の `TextStyle`（`includeFontPadding = false` + 固定 line height）で言語・font fallback による高さの揺れを吸収する。
- 取り消し線は `StrikethroughText`（`drawWithContent` + `TextLayoutResult` の行ごと描画）、件数は `RollingCountText`、行の追加・削除・配置は `Modifier.animateItem`、アイコン切替は `Crossfade`。
- task action は `AppSheet` + `AppMonthCalendar` で、TalkBack 用に `paneTitle` を設定する。
- 件数・設定値・アクセシビリティ文言も shared locale の key で解決する（`taskList.remainingCount_one` / `_other` の複数形を含む）。`system` / `top` などの raw value を表示しない。

## ジェスチャー

- `pointerInput` の key や detector 本体に再コンポーズごとに変わる lambda を渡さない。callback は `rememberUpdatedState` で参照し、`onDragEnd = { currentOnDragEnd() }` のように lambda 内で呼ぶ（`onDragEnd = currentOnDragEnd` と値で渡すと開始時の callback に固定され、古い `displayTasks` から差分を作って並び替えが元に戻る）。
- `rememberUpdatedState` に local 関数の参照（`::commitTaskListOrder`）を渡さない。Compose compiler が参照を memoize し、関数内の `val`（`displayTaskLists` など）が初回コンポーズの値に固定される。`{ ids: List<String> -> commitTaskListOrder(ids) }` のようにラムダで包む（参照のままだと空配列が pending になり、書き込み完了まで一覧が空状態になった）。
- 本文の長押し並び替えは、本文の `clickable` より後ろに `pointerInput` + `detectDragGesturesAfterLongPress` を置く（後ろの modifier が先に up を消費して編集開始の click を止める）。長押し成立前の `LazyColumn` / `HorizontalPager` の移動で長押しは取り消されるため、スクロールやページ切替を別途止めない。
- `detectDragGesturesAfterLongPress` は coroutine が取り消されても `onDragCancel` を呼ぶため、自動スクロールで画面外の行が破棄されるとその行の `onDragCancel` が届く。`onDragCancel` は `draggingTaskId` が自分の task のときだけドラッグ状態を解除する。
- 編集欄の名前は `AppTextField` の `label`（`hintText`）で付ける。`contentDescription` は入力内容の代わりに読まれる。UI テストでは `By.hint` で探す。
- フォーカスの輪は `UI.kt` の `AppIndication`（`LocalIndication`）が描く。輪は操作領域の内側に描かれるため、文字が端から始まる部品は操作領域のほうを広げる（`textFocusInset`）。
- ソフトウェアキーボードの表示中は Escape を IME が先に受け取って閉じる（フォーカスが外れ、編集が保存される）。取り消しに使う欄は `onPreInterceptKeyBeforeSoftKeyboard` で受け取る。
- IME が閉じたときの `clearFocus` は、追加欄か編集欄にフォーカスがある場合だけ行う（無条件だと Tab キーで入力欄から出た先のフォーカスが消えて先頭へ戻り、タスク行と Alt + 上下の並び替えに届かない）。

## 状態・Firebase

- `MainActivity.onCreate` の `configureFirestore()` で `PersistentCacheSettings`（`CACHE_SIZE_UNLIMITED`）を設定する。設定は Firestore の初回利用前に 1 回だけ（Activity の再生成で再設定すると例外になる）。
- 画面遷移: compact の `NavHost` と tablet のペイン選択は `AppNavigationState`（`RootScreen` の `rememberSaveable`）を共有する。compact は back stack の変化を `syncFromCompact` で書き込み、tablet から compact へ戻るときは起動時の自動遷移の代わりに `navigateCompact` で back stack を組み直す（tablet 中は `NavHost` が composition にないため、`navController` の back stack からは復元しない）。tablet のペイン履歴の戻る操作と共有コードプレビューの戻る操作は `BackHandler` で受ける。アニメーションを付けない遷移は route の `instant=true`（`isInstantNavigation()`）で表し、遷移は `sharedAxisEnter` / `sharedAxisExit` を使う。フェード中は前後の画面が半透明になるため、`NavHost` の親にアプリの背景色を敷く（ないとシステムのテーマで決まる window の背景が透け、dark で白くちらつく）。
- 起動: `warmUpStartupData()` が background thread で `Translations.preload()` と cache の先読みを行う。設定値は `StartupSettingsCache`（SharedPreferences `lightlist.startup`、uid 付き）から初回フレームで使い、起動時の分岐は `isStartupPending` だけを待つ。起動時の自動遷移は `instant=true` で積み、アニメーションを付けない。`Translations` は初回描画前にロード済みのインスタンスを `CompositionLocal` で渡す（翻訳 key の生表示を避ける）。
- `subscribeToOrderedTaskLists` は order の snapshot で taskLists の購読を張り直さない。tablet ではルートの settings と一覧の購読を子へ渡し、二重に購読しない。
- task の mutation queue は Composition の `rememberCoroutineScope` ではなく `TaskListMutationQueues`（プロセス内の taskListId 登録）で保持する（画面移動で待機中の書き込みをキャンセルしない）。書き込みの `Task` を Composition の scope で `await` して UI を待たせない。
- カレンダーの pending は `taskListId` ごとの全タスク配列と履歴を保持し、連続操作の差分を listener の旧配列から計算しない。日付計算は `currentGregorianCalendar()` を使い、`Calendar.getInstance()` に戻さない。
- 前景復帰: SDK は自身を online と判定している間は接続を張り直さないため、`onStop` から 30 秒以上経った `onStart` で `restartFirestoreNetworkAfterBackground` を実行する（Activity が作り直されても効くようプロセス内の変数で保持する）。
- `key(startupLanguage)` は言語が変わるとツリーを作り直し、配下の `rememberCoroutineScope` をキャンセルする。設定変更を挟んで最後まで走らせる処理（退会など）は Composition の scope で動かさない。
- オンライン判定は `rememberIsOnline()`（manifest に `ACCESS_NETWORK_STATE`）、同期失敗は `SyncFailureState.report()`、queue 外の batch は `commitReportingFailure`。
- 認証フォームの `AuthTextField` には Autofill 用の `contentType` を必ず設定する（サインイン / リセットは既存資格情報、サインアップは新規資格情報）。
- 通知端末の登録はルートの認証・設定の確定を起点に更新する（`onNewToken()` だけでは token が変わらない再ログインを検知できない）。
- アプリが背景のとき FCM の `notification` payload は OS が直接表示し、`onMessageReceived` を通らない。タップで起動する intent には `data`（`taskListId` / `reminderId`）がそのまま extras で入るため、`MainActivity.parseDeepLink` は自前の extra と FCM の data key の両方を見る。表示に使う `channelId` のチャンネルは事前に作っておく（未作成だと既定チャンネルに落ちる）。
- `FirebaseMessaging.getToken()` / `deleteToken()` は messaging 26 系で deprecated（後継は `register()` / `unregister()`）。token を settings に保存する現行方式のまま使うため `@Suppress("DEPRECATION")` を付け、後継 API へ移すときは 3 プラットフォームの端末登録と Functions の配信を合わせて見直す。

## 主要コマンド

- `just android lint` / `just android build` / `just android check`（lint + build）/ `just android audit`
- `just android test`（Gradle が作る専用端末で共通ベクタ・画面操作・release build の起動。`docs/testing.md`）
- `just android build-release`（内部確認用 APK。署名情報がなければ明示的な開発用 flag で debug keystore。直接の Release ビルドは署名情報がなければ失敗する）
- `just android bundle`（Play 提出用 AAB を upload key で署名し `just android verify` で検証）
- `just android upload [track] [status]`（`just android bundle` の AAB を Play Developer API で送る。既定は closed testing の `alpha` / completed、service account は `.env.local` の `LIGHTLIST_PLAY_SERVICE_ACCOUNT`）
- `just android run`（build して上書きインストール、ログインを保持）/ `just android run-clean`（アプリデータを消して入れ直す）
- `just android emulator <AVD名>` / `just android emulator-list`、`just android screenshot`
- `just android keystore-create` / `just android signing-report`
- `ANDROID_SERIAL=<端末> just android baseline-profile`（Baseline Profile の生成）
