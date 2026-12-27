# Analytics

3 プラットフォームとも Firebase Analytics を使い、イベント名と主要パラメータを揃える。

## 方針

- PII（メールアドレス、共有コード等）はイベント名・パラメータに含めない。
- イベント一覧は helper の定義数ではなく、現行 UI から実際に送信されるものだけを記載する。
- 開発時はデバッグ出力する（Web `console.log` / iOS `Logger` / Android `Log.d`）。Web のイベントログにはイベント名とパラメータ名だけを出力し、例外ログには操作名とエラー分類だけを出力する。
- Web は Firebase App 初期化済みかつ `firebase/analytics` が利用可能な環境でのみ送信する。
- Web は `send_page_view: false` で Analytics を初期化し、自動 `page_view` を送らない。`page_view` の `page_location` に共有コード、`page_title` に共有リスト名が入り、上の PII 禁止に反するため。

## 例外送信

- `app_exception` は捕捉済みの非致命例外だけを送信する。`operation` は固定の操作名、`error_category` は Firebase code または例外クラス名に限定する。
- Android は `recordNonFatalException()` で同じ固定情報だけを Crashlytics の non-fatal として記録する。Crashlytics は未捕捉例外を自動収集するため、アプリで default uncaught exception handler を差し替えない。
- `app_sync_listener_error` は Firestore listener の購読エラーを購読経路単位で送信する。1回の購読中断につき最初のエラーだけを記録し、同じ listener の再試行でイベントを連続送信しない。Android / iOS は同じ固定情報を Crashlytics の non-fatal としても記録する。
- 例外 message、ユーザー入力、メールアドレス、共有コード、時刻などの一意値を Analytics や Crashlytics の非致命エラー記録へ送らない。なお、iOS / Android の Crashlytics ユーザー識別子（`setUserId` / `setUserID`）には [release-ios.md](./release-ios.md) / [release-android.md](./release-android.md) のとおり Firebase Auth の `uid` を設定する。

## イベント一覧

- 認証: `sign_up` / `login` / `app_sign_out` / `app_delete_account` / `app_password_reset_email_sent` / `app_email_change_requested`
- タスクリスト: `app_task_list_create` / `app_task_list_delete` / `app_task_list_reorder`
- タスク: `app_task_add` / `app_task_update` / `app_task_reorder` / `app_task_sort` / `app_task_delete_completed`
- リマインダー: `app_reminder_create` / `app_reminder_update` / `app_reminder_toggle` / `app_reminder_delete`
- 共有: `app_share_code_generate` / `app_share_code_remove` / `app_share_code_join` / `share`
- 設定: `app_settings_theme_change` / `app_settings_language_change` / `app_settings_task_insert_position_change` / `app_settings_auto_sort_change` / `app_settings_haptics_change` / `app_settings_shared_notifications_change` / `app_settings_reminder_notifications_change` / `app_settings_startup_view_change`
- 例外・同期: `app_exception` / `app_sync_listener_error`

## パラメータ

- `sign_up`, `login`: `method: "email"`
- `app_task_add`: `has_date: boolean`
- `app_task_update`: `fields: string`（変わった項目だけを `text,date,pinned,taskList` の順に `,` でつなぐ。完了の切替は `completed`、ピン留め切替は `pinned`。何も変わらない編集では書き込みも送信もしない）
- `app_task_delete_completed`: `count: number`
- `share`: `method: "share_code"`, `content_type: "task_list"`
- `app_settings_theme_change`: `theme: "system" | "light" | "dark"`
- `app_settings_language_change`: `language: string`
- `app_settings_task_insert_position_change`: `position: "top" | "bottom"`
- `app_settings_auto_sort_change`: `enabled: boolean`
- `app_settings_haptics_change`: `enabled: boolean`
- `app_settings_shared_notifications_change`: `enabled: boolean`
- `app_settings_reminder_notifications_change`: `enabled: boolean`（設定画面のほか、リマインダー画面とリマインダーの保存時に有効にした場合も送る）
- `app_reminder_create`, `app_reminder_update`: `repeat: "none" | "daily" | "weekly" | "monthly" | "yearly"`
- `app_reminder_toggle`: `enabled: boolean`
- `app_settings_startup_view_change`: `view: "taskList" | "calendar" | "taskLists"`
- `app_exception`: `operation: string`, `error_category?: string`
- `app_sync_listener_error`: `source: "settings" | "task_list_order" | "task_lists" | "share_preview" | "membership" | "reminders"`, `error_category: string`
