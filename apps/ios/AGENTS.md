# iOS（apps/ios）

ルートの `AGENTS.md` を前提に、iOS 固有の規則と落とし穴をまとめる。提出手順は `docs/release-ios.md`。

## プロジェクト・ビルド

- ソースは `Lightlist/Sources/` にドメイン別のファイルで置き、名前は Web のモジュールと対応させる（`Model` / `I18n` / `Firebase` / `Sync` / `State` / `UI` / `Routes` / `Reminders` / `TaskList` / `Calendar` / `Auth` / `Settings` / `AppShell`、entry は `LightlistApp.swift`）。ファイルの追加・削除は `project.yml` の sources が拾うため、`xcodegen generate` だけでよい。
- ファイルをまたいで使う宣言に `private` / `fileprivate` を付けない（トップレベルの `private` はファイル単位）。

- commit するのは `project.yml` と `Lightlist/` 配下のソース。XcodeGen が生成する `Lightlist.xcodeproj`・`Lightlist/Info.plist`・`xcuserdata`・`build*`・`DerivedData` は含めない。例外として `Lightlist.xcodeproj/project.xcworkspace/xcshareddata/swiftpm/Package.resolved` だけは `.gitignore` の否定パターンで追跡する。
- Info.plist は `project.yml` の `info:` で生成する。`INFOPLIST_KEY_*` が効くのは Apple 定義のスカラーキーだけで、配列・辞書（`CFBundleLocalizations` の 11 言語（`zh-CN` は `zh-Hans`）・`UIAppFonts`）は `info.properties` に書く。`CFBundleDevelopmentRegion` は `options.developmentLanguage: ja` で揃える。Push capability は entitlements の `aps-environment` から automatic signing が反映するため `SystemCapabilities` は書かない。テスト target は `LightlistTests`（共通ベクタ）と `LightlistUITests`（画面操作）で、ソースは `Tests/` に置く（`docs/testing.md`）。
- `shared/locales/locales.json`・`shared/licenses/manual-licenses.json`・フォント（`shared/assets/fonts/gen-interface-jp/native/*.ttf`）は `project.yml` の sources で直接 bundle resource にし、コピーを持たない。
- Firebase plist は `Lightlist/Resources/Firebase/{Debug,Release}/GoogleService-Info.plist` に置き（gitignore 対象）、build configuration に応じて bundle 内の `GoogleService-Info.plist` へ 1 つだけコピーする。`BUNDLE_ID` と `PRODUCT_BUNDLE_IDENTIFIER` の不一致は build script で失敗させる。
- URL などの固定値は Info.plist や build setting にせず Swift の定数で持つ（Debug / Release の差は `#if DEBUG`）。
- LicensePlist の build tool plugin は `license_plist.yml` を必須設定として読む。初回 build で Xcode の trust が必要で、CLI では `xcodebuild -skipPackagePluginValidation` を使う。
- lint / format は Xcode 同梱の swift-format（設定 `.swift-format`）。`just ios lint`（`--strict`）の警告 0 を保つ。`.forEach {}` ではなく for-in、定数・変数は lowerCamelCase で書く。
- Swift 6: Firestore の `@Sendable` completion へ渡す関数は `nonisolated` にする（file 内の private 関数は MainActor と推論されてエラーになる）。async 文脈から completion 版 API を直接呼ぶと「asynchronous alternative」警告が出るため同期 helper 経由で呼ぶ。
- `List` を含む `body` は型検査が失敗しやすい（「failed to produce diagnostic」）。行のまとまりは computed property へ分け、`.onMove(perform:)` に三項演算子で関数参照と `nil` を渡さない。
- 提出: `just ios archive` が IPA を作り `just ios verify` で署名・entitlements・Firebase plist を検証、`just ios upload` で App Store Connect へ送り、続けて `just ios testflight`（`scripts/testflight.mjs`、App Store Connect API）がビルドの処理完了を待って `LIGHTLIST_TESTFLIGHT_GROUPS` のグループへ配布する。再アップロード時は `project.yml` の `CURRENT_PROJECT_VERSION` を上げる（`just ios bump`）。Team ID は Justfile の既定値（`.env.local` で上書き可）、ASC API key は `.env.local`（雛形 `.env.sample`）から読み、証明書・profile・`.p8` をリポジトリに置かない。
- AppIcon は `shared/assets/brand/logo.svg` を白背景の不透明な正方形 PNG にして全スロットへ置く。
- Privacy Manifest（`PrivacyInfo.xcprivacy`）は Crashlytics に uid を設定する限りユーザー ID の宣言を外さない。Crashlytics の例外説明にユーザー入力や生の例外理由を含めない。

## UI 部品

- 色は `AppPalette` だけを使い、system semantic color（`Color(.systemBackground)`・`Color.secondary` など）や `Color.accentColor` を UI に直接使わない。`Menu` / `Picker` のアクセントをモノクロにするため `Assets.xcassets/AccentColor.colorset` の定義を維持し、さらに `LightlistApp` のルートで `.tint(AppPalette.primary)` を指定する（iOS 27 ではアセットがあってもシステムの青になる）。`Toggle` には `.tint(AppPalette.toggleTint)` を付ける（`AppPalette.primary` だとダークモードで標準スイッチの白つまみと同化する）。`Form` の行の `Button` ラベルは `.foregroundStyle(Color.primary)` で指定する（`.primary` だけだと tint 基準の青になる）。
- 共通部品は `UI.swift` にあり、画面ごとに独自スタイルを作らない: `AppButtonStyle` / `AppIconButtonStyle` / `.appField()` / `AppFormField` / `AppAlert` / `AppDialog` / `AppPageTitle` / `MonthCalendarView` / `FittedSheetModifier` / `SidebarToggleButton`。SF Symbols は `.font(.system(size:))` で固定せず `.appIconFont(size:weight:)` で Dynamic Type に追従させる。`.textFieldStyle(.roundedBorder)`・`.buttonStyle(.borderedProminent)` / `.bordered`・`DatePicker(.graphical)` は使わない。
- シート（リスト作成・参加・編集・共有・リマインダー編集）は `AppDialog` で共通骨格（`AppActionSheetHeader` + `ScrollView` + 下部固定フル幅 `.primary` ボタン、確定以外の削除・解除操作は本文末尾）にし、内容に合わせた高さ + `.large` の detent にする（`ReminderEditorSheet` も Android と同じく内容に合わせる）。task action sheet は `FittedSheetModifier`（iOS 18 以降の iPad は `.form.fitted`）、カレンダーのタスクシートは `.large` で下部固定ボタン構成を揃える。確認操作は `.alert` を使う。ただし `.alert` はボタンを押すと必ず閉じるため、失敗を同じ画面に出す確認（退会）は `AppDialog` にする。シートから別のシートへ移るときは重ねず、次の内容を保留して元のシートの `onDismiss` で開く（閉じる途中に提示すると表示されない）。
- push 画面は標準ナビゲーションバー（標準の戻るボタン・戻るスワイプ）を使い、自前ヘッダーに置き換えない。タイトル書体は `LightlistApp.init` の `UINavigationBar.appearance()` で指定する。root のタスクリスト一覧はバーを隠すが、戻るボタンのラベルに使われるため `.navigationTitle` は付ける。regular 幅（`horizontalSizeClass == .regular` かつ `AppMetrics.regularLayoutMinWidth` 以上。size class だけで判定すると iPad 縦画面が分割ビューになる）は `NavigationSplitView` のサイドバーに `TaskListsView` を置き、バーを隠して `AppPageTitle` を本文に置く。バーを隠すとシステムのサイドバー開閉ボタンが出ないため、`columnVisibility`（`.all` / `.detailOnly`）を `SidebarToggleButton` で切り替える（表示ボタンはタスクリスト詳細では背景色の配色に合わせるため `RegularTaskListDetailPagerView` の中に重ねる）。外部からの遷移（通知・deep link）は `path` と regular 用の選択状態の両方を更新し、layout の切り替えは `syncNavigation` で引き継ぐ。
- iOS 26 の toolbar item は既定で Liquid Glass のボタン風背景が付く。今日の日付など操作できない表示は `.principal` に置き、`sharedBackgroundVisibility(.hidden)` + `allowsHitTesting(false)` にする（`.topBarTrailing` などボタン用の placement に置かない）。
- タスクリストの背景色は `resolveTaskListBackgroundColor` で解決し、背景色付きのページとインジケータは `taskListColorScheme` で `.light` に固定する。sheet / alert はその外側に置き、履歴 popover には元の `colorScheme` を渡す。共有プレビューのバーは `taskListNavigationBar` で塗り、compact のタスクリスト詳細のバーは `Color.clear` の背景 + `toolbarColorScheme(.light)` にして `TaskListPagerBackground` を透かす（`toolbarColorScheme` はバー背景が visible のときだけ効く）。背景は top chrome の `safeAreaInset` より外側に付ける。
- タスクの追加・本文編集欄は `TextField(axis: .vertical)` + `onChange` で改行を検出して取り除き、確定する（追加欄は `.lineLimit(1)` で 1 行に保つ）。ただし iOS 26 では縦軸 TextField でも Return は改行を入れず、`onSubmit` を呼んで first responder を外す。そのため追加欄は `onSubmit` でも追加し、次のランループでフォーカスを戻す。編集欄も `onSubmit` で確定し、読み上げのフォーカスを本文へ戻す（フォーカス外れの確定では戻さない）。Return は `onKeyPress` に届かないため、候補の確定も `onSubmit` 側で行う。
- XCUITest の `typeKey` は、文字キーと矢印キー（修飾キー付きを含む）をアプリへ届けるが、Escape・Tab・Delete は届けない。これらの操作は UI テストの失敗をアプリの不具合とみなさず、実際のキーボードで確かめる。
- 全画面ルートと sheet / dialog は `frame(maxWidth: .infinity, maxHeight: .infinity)` を保ち、safe area は背景ビューだけで無視する。

## タスクリスト詳細・並び替え

- 横ページャー（`TabView(.page)`）は戻るスワイプを横取りするため、`PagerBackSwipeEnabler` が先頭ページでの右スワイプ（LTR のみ）を検出する recognizer を足す。ページャーの pan / swipe recognizer にはこの recognizer と `interactivePopGestureRecognizer` の失敗を要求する。iOS 26 以降はこの recognizer の成立でページャーの pan を失敗させ、指に追従する標準の `interactiveContentPopGestureRecognizer` に pop を任せる（同時認識を許可し、次のランループで transition が始まっていなければ従来どおり `popViewController` する）。iOS 17〜25 は成立時に `popViewController` する。
- compact のインジケータは `safeAreaInset(edge: .top)` に固定し、各ページはその下端で `mask` してタスクがインジケータの下へスクロールしないようにする。背景色はページやバーごとに塗らず、画面全体に敷いた `TaskListPagerBackground` だけがスワイプ量に合わせて 2 色に分けて描く（ページの背景はナビゲーションバー・インジケータ行・下端の safe area へ届かず、色の境界が途切れる）。compact の `TabView` は左右の safe area を無視して画面幅に広げ、ページの端と色の境界を一致させる。スクロール量は `@Observable` の `TaskListPagerProgress` をインジケータと `TaskListPagerBackground` だけが読み、ページを再描画しない。
- タスクリスト一覧は `List` + `.onMove` + `.environment(\.editMode, .constant(.active))` で行末に標準ハンドルを常時表示する（`onDelete` は付けない）。行内に `NavigationLink` を置くと disclosure が付くため、遷移は `Button` で path を操作する。
- タスク一覧は `List` にしない（行頭に handle を置けず、常時編集モードでは本文の長押しドラッグが無効になり、ドラッグ中に横ページャーが切り替わる）。`ScrollView` 内の `LazyVStack` で描き、`.contextMenu` も付けない。
- ドラッグは親 `ScrollView` の named coordinate space を基準に追跡し、swap 判定は `GeometryReader` で集めた隣接行の高さ（`taskItemHeights`、未計測は現在行の高さで代用）だけを使う。`frame(in:)` の位置監視を drag state に戻さない。
- 本文の長押し並び替えは `TaskLongPressDragGesture`（`UIGestureRecognizerRepresentable`、iOS 18 以降）で付ける。SwiftUI の `LongPressGesture.sequenced(before: DragGesture)` は `simultaneousGesture` だとスクロールとページ切替を止め、`gesture` だと発火せず、`highPriorityGesture` だとタップ編集を壊す。`Button` に付けた representable も発火しないため、iOS 18 以降の本文は `onTapGesture` + button trait の非 `Button`、iOS 17 は `Button` のまま（drag handle だけで並び替え）にする。
- 表示用のタスク配列（`displayTasks`）は並べ替えを伴う computed property のため、`ForEach` の行 closure 内で参照せず、body 側で 1 回だけ計算して行へ渡す（行ごとに参照すると行数 × 全件ソートになる）。
- `@Published` は値が変わったときだけ代入する（`OrderedTaskListViewModel` / `SettingsViewModel` は metadata だけの snapshot でも呼ばれ、同値の代入でも全画面が再評価される）。
- 取り消し線は `StrikethroughText` の mask で伸ばし、件数は `numericText` で差し替える。
- pin prefix の照合に `.diacriticInsensitive` を使わない（大文字小文字だけを無視する）。
- 本文編集中に別タスクの本文をタップすると、`isTextFieldFocused` が `true` のまま編集対象だけが切り替わり `onChange(false)` が来ない。前の編集は `startEdit` で明示的に確定する（Web は textarea の blur、Android は `startTaskEditing` で確定している）。

## 状態・Firebase

- 認証状態の監視と認証画面の表示は `RootView` に集約する。子 view は `currentUserId` を引数で受け取り、`onAppear` と `onChange(of: currentUserId)` で view model を bind する。settings は `RootView` の `SettingsViewModel` 1 つだけが購読し（テーマ・言語・UserDefaults キャッシュ・通知端末の登録・初期データの自己修復を担う）、子は `environmentObject` で参照する。
- `taskListOrder` / `taskLists` の listener は `TaskListsSource.shared` の 1 組だけにし、`RootView` が認証状態に合わせて bind する。一覧・詳細・カレンダー・リマインダーの `OrderedTaskListViewModel`（`CalendarViewModel` を含む）は source を購読して map するだけで、自前の listener を持たない。`TaskListsView` は `onDisappear` で購読を解除しない（push / pop で再購読させない）。task の mutation queue は view ではなく `TaskListMutationQueues`（プロセス内の taskListId 登録）で保持する。
- 起動: `LightlistApp.init` で `FirebaseApp.configure()` 直後に `PersistentCacheSettings`（無制限）を設定し、`TaskListsSource.shared.bind` で `Auth.auth().currentUser` の uid による一覧の購読を始め、`warmUpStartupData()` で settings の cache 読み取りを始める。`RootView.startListening` も auth listener の通知を待たずに現在の uid で settings / 一覧を bind する（通知は同じ uid なら no-op）。settings は `StartupSettingsCache`（UserDefaults、uid 付き）の保存値を bind 時に使い、言語・テーマ・起動画面は同じ保存値（`lightlist.language` / `lightlist.theme` / `lightlist.startupView`）を初回フレームで使う。初期 path は `AppRoute.startupPath()` で決める。`publishTaskLists` は `.loading` 中でも非空になれば `.ready` にする。
- `Translations` は `locales.json` の parse 結果を static にキャッシュし、`t()` は load 時に平坦化した key で引く。未ログイン時の言語は `resolveDeviceLanguage()` で決める。`RootView` が locale・gregorian calendar・`layoutDirection` をルート環境に設定する。
- deep link は `PendingDeepLink` へ変換して `RootView` で振り分ける。`path` を同じ種類の画面へ差し替えると SwiftUI は遷移先の `@State` を引き継ぐため、`navigationDestination` の `TaskListDetailPagerView` には `taskListId` と `externalNavigationRevision` からなる `.id` を付ける（ないと、リストを表示したまま通知をタップしても切り替わらない。スワイプでは `path` が変わらないため `taskListId` だけでは足りない）。
- `navigationDestination` の closure へ渡す `@State` は、`body` 側で一度ローカル変数に読んでから使う。closure の中だけで読むと `RootView` が更新対象にならず、遷移先へ古い値が渡る。
- Auth の callback と listener からの state 更新は MainActor 上で行い、ログイン completion で `error` と `result` がともに空の場合も汎用エラーを表示する。
- オンライン判定は `NetworkStatus.shared`、同期失敗は `SyncFailureCenter.shared.report()`。queue 外の batch（リスト作成・削除）は `commitReportingFailure(_:)` で commit する。
- 前景復帰時の Firestore 再接続は SDK が行うため、Web / Android のような張り直しを追加しない。
- FCM token は `didRegisterForRemoteNotificationsWithDeviceToken` で APNs token を設定した後に取得する（`registerForRemoteNotifications()` の直後には取れない）。token API の非推奨警告は残す（登録方式は `docs/notifications.md` の仕様で、installation ID へ移行しない）。

## 主要コマンド

- `just ios format` / `just ios lint` / `just ios build` / `just ios build-release` / `just ios check`（lint + 両 build）/ `just ios audit`
- `just ios test [機種]`（専用 simulator で共通ベクタと画面操作。`docs/testing.md`）
- `just ios run [名前または UDID]`（build して simulator へインストール・起動）、`just ios simulator <名前または UDID>` / `just ios simulator-list`、`just ios screenshot [ファイル名] [名前または UDID]`
- Xcode 27 には Simulator.app がない。GUI は `DeviceHub.app`（`open -a DeviceHub`、AppleScript の process 名も `DeviceHub`、window 名は `<端末名> – iOS <版>`）で、`open -a Simulator` は失敗する。simulator の操作は `xcrun simctl` で行い、名前で端末を選ぶ処理は `just _udid` を通す。
- `just ios archive` / `just ios verify` / `just ios upload` / `just ios testflight` / `just ios signing-report`
- `xcodegen generate`（`project.yml` → `.xcodeproj`）
