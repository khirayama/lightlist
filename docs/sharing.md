# 共有

タスクリストを共有コード経由で他ユーザーへ開く仕組み。データ構造は [data-model.md](./data-model.md) を参照。

## 共有コード

- 8 文字の英大文字・数字を暗号学的乱数で生成する。Web は `crypto.getRandomValues`、iOS は `SecRandomCopyBytes`、Android は `SecureRandom`。
- `generateShareCode()`: 既存コードがあれば削除してから新しいコードへ置き換える。生成試行は最大 10 回。
- `removeShareCode()`: `taskLists.shareCode` を `null` に戻し、対応する `shareCodes` ドキュメントを削除する。
- 生成・削除は transaction ではなく、サーバーから現在のリストを取得した後の batch write で `shareCodes` と `taskLists.shareCode` を更新する。既存 `shareCode` の doc は正規化（trim + uppercase）した ID で同 batch 削除する。Rules も更新・解除・リスト実体削除時に旧コード文書の削除を要求する。同時操作で前提が変わった書き込みは失敗し、画面のエラーを確認して再実行する。
- リスト実体削除（アカウント削除を含む）でも、残った `shareCode` に対応する `shareCodes` doc を残さない。
- 共有コードの解決ではコード文書をサーバーから取得する。Rules がリストの現在のコードと一致しない文書の取得を拒否するため、`permission-denied` は「該当なし」として扱う。未参加者は対象リストを読めないため、リスト本体は読まない。古いコード文書が残っていても共有先を解決できず、共有コードを新たに開くには接続が必要になる。
- 外部入力、deep link、既存の `taskLists.shareCode` から Firestore document path を作る前に、trim + uppercase 後の完全一致 `^[A-Z0-9]{8}$` を必ず検証する。不正な値は未検出として扱い、不正な document path を作らない。
- 共有シートのコピー操作は、コード文字列ではなく共有 URL（Web は `${origin}/sharecodes/?code=CODE`、native は `https://lightlist.app/sharecodes/?code=CODE`）をクリップボードへ入れる。コード自体は読み取り専用の等幅フィールドに表示する。コピー成功の表示は最後の成功から 2 秒間とし、共有シートを閉じるかコードが変わったら解除する。閉じた画面への遅延結果は反映しない。
- Web / iOS / Android の共有シートは、発行済み共有コードの参加 URL を QR コードでも表示する。QR を読み取れない場合に備え、共有 URL のコピーと共有コードの表示も維持する。native は Debug / Release とも HTTPS 正規形 `https://lightlist.app/sharecodes/?code=CODE` を使う。開発 Firebase project で生成したコードは本番サイトでは解決できない。
- 1 リストにつき有効な `shareCodes` doc は最大 1 件。`shareCodes/{code}` の作成は、同一 commit で `taskLists/{taskListId}.shareCode == code` になることを rules が要求する。`taskLists` から辿れない共有コードは発行できないため、共有解除で必ず全コードが失効する。
- `taskLists.shareCode` へ書けるのは `null` か `^[A-Z0-9]{8}$` のみ。新しいコードを設定する場合は同一 commit で対応する `shareCodes` doc を作る必要がある。

## リストへの参加

- `addSharedTaskListToOrder()`: `taskListOrder/{uid}` と自分の membership document をサーバーから読み（オフラインでは失敗させ、cache の旧状態から加算しない）、その後の batch write で次を行う。
  - 自分の `taskListOrder` に末尾追加する。
  - `taskLists/{taskListId}/members/{uid}` に共有コード加入の証明を作る。
  - `memberCount` を `+1` し、`memberKeys` に自分の key を追加する。
  - `taskListOrder/{uid}` が欠損していても merge 書き込みで自動作成する。
  - 既に追加済みなら no-op とし、`memberCount` を重複加算しない。
- 「リストに参加」での失敗は、コードの形式不正・該当なしを `pages.sharecode.notFound`、それ以外を `pages.sharecode.addToOrderError` として同じ sheet / dialog 内に表示する。SDK のメッセージはそのまま表示しない。
- 「リストに参加」の入力は共有コードのほか、共有 URL（`https://lightlist.app/sharecodes/?code=CODE`）も受け付け、参加前にコードへ正規化する。

## 共有権限モデル

- 共有 URL を知っているユーザーは、未認証でも共有リストをプレビュー閲覧できる。
- 共有コードはプレビュー取得用の bearer credential として扱う。未参加者が読めるのは通知 Functions が `shareCodes/{shareCode}.preview` に書く写し（`name` / `background` / `tasks`）だけで、`taskLists/{taskListId}`（`history` / `memberKeys` を含む）は membership を持つユーザーだけが読める。コードを解除・再発行すると旧コードの文書は消え、`taskListId` を知っていても読めない。
- プレビューの写しはリストの書き込みイベントから非同期に作られるため、コード発行直後は `preview` が無いことがある。この間は読み込み中として扱う。
- 対象リストの `name` / `tasks` / `history` / `background` の更新には membership document が必要で、未参加のコード保持者による編集は Rules で拒否する。
- ただし共有コードの発行・再生成・失効は `shareCodes` への書き込みを伴うため、認証済みかつ membership document を持つユーザーだけが行える。コード保持者が任意のコードを勝手に張り替えることはできない。
- 自分の一覧へ追加する操作だけは認証が必要。
- `taskListOrder/{uid}` は表示順専用であり、認証済みユーザーが任意の `taskListId` を追加しても権限は付与されない。加入時は、正しい共有コードを含む membership document を同一 batch で作成する。

## 画面導線

- Android の共有コードプレビューはシステムの戻る操作で閉じる（アプリは閉じない）。
- Web の共有コードプレビューの戻るボタンはブラウザの履歴を 1 つ戻る。共有 URL を新しいタブで直接開いたときなど、戻る先がない場合はアプリ（`/app/`）へ移動する。
- 共有コードプレビューは未認証でも開く。未参加ユーザーには `preview` の写しを読み取り専用で表示し、task の追加・完了・編集・並び替えを含む編集 UI を表示しない。参加済みユーザー（membership あり）はリスト本体を購読して通常の編集 UI を表示する。編集と共有コード管理、タスクリスト削除の導線は membership document を持つユーザーにだけ表示する。ログイン済みかつ未参加のときだけ加入導線を表示し、参加に成功したら 3 プラットフォームともそのリストの詳細を開く。
- 共有 URL は `https://lightlist.app/sharecodes/?code=CODE` の 1 形式だけとし、iOS は Universal Links、Android は App Links で開く。custom scheme は持たない。
