---
name: Lightlist
description: 必要なものだけが定位置にある、墨色とグレーのタスクリスト。色は利用者がリストに選ぶ。
colors:
  ink: "#111827"
  ink-hover: "#1f2937"
  ink-inverse: "#f9fafb"
  ink-inverse-hover: "#e5e7eb"
  desk: "#f9fafb"
  desk-dark: "#030712"
  surface: "#ffffff"
  surface-dark: "#111827"
  label: "#374151"
  text-secondary: "#4b5563"
  text-secondary-dark: "#d1d5db"
  control-border: "#6b7280"
  divider: "#d1d5db"
  divider-dark: "#374151"
  muted-text: "rgb(17 24 39 / 0.64)"
  muted-text-dark: "rgb(249 250 251 / 0.68)"
  muted-text-on-color: "rgb(17 24 39 / 0.84)"
  muted-icon: "rgb(17 24 39 / 0.5)"
  muted-icon-dark: "rgb(249 250 251 / 0.55)"
  muted-icon-on-color: "rgb(17 24 39 / 0.66)"
  row-hover: "rgb(17 24 39 / 0.05)"
  row-hover-dark: "rgb(249 250 251 / 0.06)"
  row-active: "rgb(17 24 39 / 0.07)"
  row-active-dark: "rgb(249 250 251 / 0.1)"
  danger: "#dc2626"
  danger-hover: "#b91c1c"
  danger-dark: "#f87171"
  list-red: "#F87171"
  list-yellow: "#FBBF24"
  list-green: "#34D399"
  list-blue: "#38BDF8"
  list-indigo: "#818CF8"
  list-purple: "#A78BFA"
typography:
  display:
    fontFamily: "Gen Interface JP Display, Gen Interface JP, Hiragino Sans, Yu Gothic, system-ui, sans-serif"
    fontSize: "clamp(3rem, 5.6vw, 4.6rem)"
    fontWeight: 700
    lineHeight: 1.15
    letterSpacing: "-0.055em"
    fontFeature: "\"palt\" 1"
  headline:
    fontFamily: "Gen Interface JP Display, Gen Interface JP, Hiragino Sans, Yu Gothic, system-ui, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 600
    lineHeight: "2rem"
    letterSpacing: "0.01em"
    fontFeature: "\"palt\" 1"
  title:
    fontFamily: "Gen Interface JP Display, Gen Interface JP, Hiragino Sans, Yu Gothic, system-ui, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 600
    lineHeight: 1.4
    letterSpacing: "0.01em"
    fontFeature: "\"palt\" 1"
  task:
    fontFamily: "Gen Interface JP, Hiragino Sans, Yu Gothic, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 500
    lineHeight: "1.75rem"
  body:
    fontFamily: "Gen Interface JP, Hiragino Sans, Yu Gothic, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: "1.25rem"
  label:
    fontFamily: "Gen Interface JP, Hiragino Sans, Yu Gothic, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 600
    lineHeight: "1.25rem"
  caption:
    fontFamily: "Gen Interface JP, Hiragino Sans, Yu Gothic, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 400
    lineHeight: "1rem"
rounded:
  md: "6px"
  lg: "8px"
  xl: "12px"
  task-input: "14px"
  2xl: "16px"
  sheet-wide: "20px"
  auth-card: "24px"
  sheet: "28px"
  full: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
  2xl: "40px"
components:
  button-primary:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.ink-inverse}"
    typography: "{typography.label}"
    rounded: "{rounded.xl}"
    padding: "0 16px"
    height: "44px"
  button-primary-hover:
    backgroundColor: "{colors.ink-hover}"
  button-primary-dark:
    backgroundColor: "{colors.ink-inverse}"
    textColor: "{colors.ink}"
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.label}"
    rounded: "{rounded.xl}"
    padding: "0 16px"
    height: "44px"
  button-tonal:
    backgroundColor: "{colors.row-active}"
    textColor: "{colors.ink}"
    typography: "{typography.label}"
    rounded: "{rounded.xl}"
    padding: "0 16px"
    height: "44px"
  button-ghost:
    textColor: "{colors.text-secondary}"
    typography: "{typography.label}"
    rounded: "{rounded.xl}"
    padding: "0 12px"
    height: "44px"
  button-ghost-hover:
    backgroundColor: "{colors.row-hover}"
    textColor: "{colors.ink}"
  button-danger:
    textColor: "{colors.danger}"
    typography: "{typography.label}"
    rounded: "{rounded.xl}"
    padding: "0 12px"
    height: "44px"
  button-destructive:
    backgroundColor: "{colors.danger}"
    textColor: "{colors.surface}"
    typography: "{typography.label}"
    rounded: "{rounded.xl}"
    padding: "0 16px"
    height: "44px"
  button-destructive-hover:
    backgroundColor: "{colors.danger-hover}"
  icon-button:
    rounded: "{rounded.xl}"
    size: "48px"
  field:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.xl}"
    padding: "8px 14px"
    height: "44px"
  add-task-input:
    backgroundColor: "rgb(255 255 255 / 0.92)"
    textColor: "{colors.ink}"
    rounded: "{rounded.task-input}"
    padding: "10px 48px 10px 14px"
  nav-row:
    textColor: "{colors.label}"
    rounded: "{rounded.xl}"
    padding: "0 12px"
    height: "44px"
  nav-row-active:
    backgroundColor: "{colors.row-active}"
    textColor: "{colors.ink}"
  settings-card:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.xl}"
    padding: "12px 16px"
  calendar-day-selected:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.ink-inverse}"
    rounded: "{rounded.full}"
---

# Design System: Lightlist

3 プラットフォームで動いている実装から抽出した記録。値は Web（`apps/web/src/styles/`）を基準に書き、iOS / Android で異なるところは本文に示す。実装の定数と食い違ったときは実装が正しいので、このファイルを直す。

## Overview

**Creative North Star: "片付いた机"**

必要なものだけが定位置にある作業面。淡いグレーの面が机、墨色の文字と細い線が道具で、どちらも用事そのものより目立たない。画面を開いたら、書く場所と次にやることがすぐ目に入る。

静けさは飾りを足して作るのではなく、減らして作る。階層は面の明るさの差と余白で示し、枠線・影・囲いは役割があるところにだけ置く。操作は各 OS の標準のままにして、アプリらしさは書体・配色・余白・角丸だけで出す。

色は UI の側から持ち込まない。利用者がリストに選んだ色だけが画面に広がり、「いまどのリストにいるか」を伝える。色のないリストは机と同じグレーのまま使える。

避ける見た目は 4 つ。多機能な業務ツール風、ゲーム的な演出、装飾的な SaaS 風、紙や文具の模写。「机」は整理のしかたの比喩であり、机や紙を描くことではない。

**Key Characteristics:**

- アクセント色を持たない、墨色とグレーのモノクロ
- 利用者が選んだ 6 色だけが、リストの画面全面に広がる
- 影のない面。浮いて重なるものだけが影を持つ
- 44px 以上の操作領域と、行の先頭でそろうアイコンと文字
- 日本語の見出しは詰め組み、本文は読みやすさ優先の素直な組み
- 短く控えめな動き。動きを減らす設定ではすべて止まる

## Colors

青みをわずかに含む墨色とグレーだけの配色に、利用者が選ぶ 6 色が加わる。

### Primary

- **墨** (`ink` #111827): 文字、主ボタン、選択中の日付、オンのスイッチ、ページ位置の点。ダークでは役割を反転し、`ink-inverse` (#f9fafb) が同じ仕事をする。
- **墨・ホバー** (`ink-hover` #1f2937 / ダーク `ink-inverse-hover` #e5e7eb): 主ボタンのホバーだけに使う。

### Neutral

- **机** (`desk` #f9fafb / ダーク `desk-dark` #030712): ページの背景と、色を選んでいないリストの背景。
- **面** (`surface` #ffffff / ダーク `surface-dark` #111827): 設定カード、リマインダー一覧、サイドバー、sheet、dialog。机の上に置かれるもの。
- **補助の墨** (`muted-text` 64% / ダーク 68%): 日付、件数、見出しラベル、プレースホルダー。
- **補助のアイコン** (`muted-icon` 50% / ダーク 55%): 完了の丸、drag handle、行末のアイコン。文字には使わない。
- **行の反応** (`row-hover` 5%、`row-active` 7% / ダーク 6%、10%): ホバー、選択中の行、トーンボタンの地。
- **操作の枠** (`control-border` #6b7280): 入力欄、副ボタン、今日の日付の輪、色なしの丸。ライトとダークで同じ値。
- **区切り線** (`divider` #d1d5db / ダーク `divider-dark` #374151): カード内の行の間だけ。
- **ラベル** (`label` #374151) と **副次の文字** (`text-secondary` #4b5563 / ダーク #d1d5db): 入力欄のラベル、サイドバーの行、ゴーストボタン。`text-secondary` はフォーカスの輪も兼ねる。

### 状態の色

- **危険** (`danger` #dc2626 / ダークの文字は `danger-dark` #f87171): 削除とエラーだけ。
- **通知帯**: 失敗は赤、成功は緑のごく淡い地に濃い文字（Tailwind の red / emerald の 50・200・900）。

### 利用者の色

- **赤** (`list-red` #F87171)、**黄** (`list-yellow` #FBBF24)、**緑** (`list-green` #34D399)、**青** (`list-blue` #38BDF8)、**藍** (`list-indigo` #818CF8)、**紫** (`list-purple` #A78BFA): リストの背景全面と、そのリストを指す丸にだけ使う。
- 色の上では文字は墨のまま、補助の文字は 84%、補助のアイコンは 66% に濃くし、入力欄の枠は #374151 にする。墨の文字は 6 色すべてで 5.9:1 以上、補助の文字は 4.6:1 以上、補助のアイコンは 3.3:1 以上になる。

### LP の灰色

- LP と法的ページの文字と区画は、青みのない灰色（文字 #151515・#5d5d5d、区画 #f5f5f5、ボタン #171717）で描かれている。ヒーローだけはアプリと同じ墨と机の色を使う。

### Named Rules

**The Owner's Color Rule.** 色相は利用者のもの。UI が色を使ってよいのは削除・エラー・成功の通知だけで、強調や装飾には墨の濃淡を使う。

**The Always-Light Color Rule.** 色付きのリストは、ダークテーマでもライトの配色で描く。そこから開く sheet・dialog・メニューはアプリのテーマに戻す。

**The Two Mutes Rule.** 補助の文字と補助のアイコンは別の濃さを使う。アイコン用の濃さを文字に使うとコントラストが足りなくなる。

## Typography

**Display Font:** Gen Interface JP Display（フォールバック: Gen Interface JP, Hiragino Sans, Yu Gothic, system-ui）
**Body Font:** Gen Interface JP（フォールバック: Hiragino Sans, Yu Gothic, system-ui）
**Label/Mono Font:** 等幅は共有コード、API トークン、設定例だけ。OS の monospace を使う。

**Character:** 日本語と欧文を同じ調子で組める実務的なゴシック。見出しだけ詰め組み（`palt`）の Display に切り替え、大きさよりも太さと書体の差で見出しと本文を分ける。

### Hierarchy

- **Display** (700, clamp(3rem, 5.6vw, 4.6rem), 1.15, -0.055em): LP のヒーローだけ。日本語は最大 5.75rem まで大きくする。
- **Headline** (600, 1.5rem / 2rem): カレンダー・リマインダー・設定の画面名。iOS は Display Bold 26pt。
- **Title** (600, 1.25rem / 1.4): タスクリスト名。iOS は 20pt、Android は 20sp。
- **Task** (500, 1rem / 1.75rem): タスクの本文。ピン留めは 700、完了は `muted-text` + 取り消し線。iOS は 17pt。
- **Body** (400, 0.875rem / 1.25rem): 説明文、空の状態の案内。iOS は 15pt。
- **Label** (600, 0.875rem / 1.25rem): ボタン。設定行とナビゲーション行は 500、選択中のナビゲーション行は 600。
- **Caption** (400, 0.75rem / 1rem): 日付、件数、補足。区分の見出しは 600。

Display 書体は Bold の 1 書体だけを同梱しているため、600 の指定でも 700 で表示される。

### Named Rules

**The Four Weights Rule.** 使う太さは 400 / 500 / 600 / 700 だけ。強調は太さで付け、斜体や色で付けない。

**The Tabular Time Rule.** 時刻・今日の日付・件数は等幅数字（`tabular-nums`）で組み、数字が変わっても位置を動かさない。

**The Growing Row Rule.** 文字サイズを拡大したら行の高さを伸ばす。文字を切ったり縮めたりしない。

## Layout

4px 単位の余白に、行と行の間を空けない密な一覧を組み合わせる。ゆとりは行の内側（タスク行 48px、操作行 44px 以上）で作り、行間には足さない。

- **本文幅:** タスクの列は最大 42rem (672px)、設定とリマインダーは 40rem (640px)、カレンダーは 72rem。長い行を作らない。
- **サイドバー:** 幅 360px。余白 8px、アイコン 20px、間隔 12px、行 44px、角丸 12px の 5 つの基準値から、他の寸法をすべて計算で出す。3 プラットフォームで同じ基準値を使う。
- **ページの余白:** 左右 1rem、40rem 以上で 1.5rem。上は 1.5rem、広い画面で 2.5rem。
- **切り替え:** 狭い画面は 1 画面ずつ横に送り、広い画面はサイドバーと本文を並べる。境目は Web が 64rem (1024px)、iOS / Android が 840pt / 840dp。40rem で sheet が下端から中央に変わる。
- **カレンダー:** 広い画面では月（18〜26rem）と一覧の 2 列、間隔 3rem。月は上に固定する。
- **LP:** 最大 72rem。ヒーローは 2 列、60rem 未満で 1 列の中央ぞろえ。区画の上下余白は 4rem、広い画面で 6rem。

### Named Rules

**The One Spine Rule.** 一覧の中では、アイコンの中心と文字の始まりをそれぞれ 1 本の縦線にそろえる。日付や見出しは文字の線に合わせる。

**The Mirror Rule.** 左右は「開始側・終了側」で指定する。アラビア語で反転しても、そろえ方と操作が崩れないようにする。

## Elevation & Depth

標準は影なし。奥行きは机 (`desk`) と面 (`surface`) の明るさの差だけで示す。影は、他の内容に重なって浮くものが「重なっている」ことを伝えるためだけに使う。

### Shadow Vocabulary

- **重なる面** (`0 25px 50px -12px #00000040`): sheet と dialog。背後は 40% の黒と 8px のぼかしで沈める。
- **開いた候補** (`0 10px 15px -3px #0000001a, 0 4px 6px -4px #0000001a`): タスク入力の候補一覧。1px の枠線と組み合わせる。
- **LP の実機画面** (`0 10px 24px #11182716`、`0 18px 40px #1111111f`): 端末の画像とカレンダーの画面見本。

### Named Rules

**The Floating Only Rule.** 影を持てるのは、閉じると消えるものと、LP の製品画像だけ。ボタン、入力欄、カード、行には影を付けない。

## Shapes

角丸は大きさに応じて段階的に変える。操作部品は 12px、面は 12〜16px、画面の端から出る sheet は 28px。押せるものと置いてある面は同じ 12px でそろえ、形だけで区別しようとしない。

- **12px** (`xl`): ボタン、入力欄、ナビゲーション行、設定カード、通知帯。基準の角丸。
- **14px** (`task-input`): タスクの追加欄だけ。画面の主役としてわずかに柔らかくする。
- **16px / 20px**: 確認の dialog と Web の認証カード、sheet 内のカレンダー / 広い画面の中央 sheet。
- **28px** (`sheet`): 下端から出る sheet の上 2 角。
- **円** (`full`): 完了の丸 (20px)、カレンダーの日付、色見本、リストの丸 (10px)、オフライン通知、LP のボタン。
- **線:** 枠線は 1px、完了の丸と色なしの丸は 1.5px。iOS は連続曲線の角丸を使う。

## Components

### Buttons

静かで押しやすい。どれも高さ 44px、左右 16px（ゴーストと危険は 12px）、角丸 12px、文字は Label。

- **Primary:** 墨の地に白い文字。保存や作成など、その場の確定操作。
- **Secondary:** 面の地に `control-border` の枠線。
- **Tonal:** `row-active` の地に墨の文字。一覧に物を足す操作（新規作成、リストに参加、タスクを追加）。
- **Ghost / Danger:** 地なし。補助の操作と、文字だけの削除。
- **Destructive:** 赤の地に白い文字。確認の dialog で削除を確定するときだけ。
- **Hover / Focus:** 地の色を 0.15 秒で変える。フォーカスは 2px の輪を 2px 離して置く。押すと 0.97 倍に縮み、弾んで戻る。
- **Disabled:** 不透明度 0.45。
- **アイコンボタン:** 48px 四方、アイコン 20〜24px。押すと 0.94 倍。

LP のボタンだけは円形の端（9999px）にする。

### Inputs / Fields

- **Style:** 面の地（ダークは机の色）に `control-border` の 1px 枠線、高さ 44px、角丸 12px、文字 1rem。
- **Focus:** 枠線を `text-secondary` に変え、同じ色を 1px 重ねて太く見せる。
- **Error:** 欄の下に `danger` の Caption。色だけに頼らず文章で伝える。
- **Disabled:** 不透明度 0.6。

### Cards / Containers

- 面の色、角丸 12px、余白 12px 16px。枠線も影も付けない。
- カードの先頭に `muted-text` の小見出し、行の間に区切り線だけを置く。

### Navigation

- サイドバーの行は高さ 44px。ホバーは `row-hover`、選択中は `row-active` の地に、墨の文字と 600 の太さを重ねる。
- リスト行は先頭にリストの丸、2 段目に未完了の件数、行末に drag handle。handle はマウスではホバーかフォーカスで現れ、タッチでは常に見える。
- リスト間は横ページ送り。現在位置は 8px の点で示し、送っている途中は点が次の点へ伸びる。

### Task Row（固有部品）

- 並びは drag handle、完了の丸 (20px)、本文、行末のアイコン。操作領域はどれも 48px 四方。行に枠も区切り線も付けない。
- 日付は本文の上に Caption で置き、本文の始まりにそろえる。
- 行末のアイコンはカレンダー。ピン留め中はピンに替わり、本文が 700 になる。
- 未完了のうち、日付が今日以前のものだけは日付を墨・600 にする。赤は使わない。
- 完了すると丸が塗りつぶされてチェックが描かれ、本文に取り消し線が伸び、色が `muted-text` に下がる。行全体は薄くしない。

### Task Toolbar（固有部品）

- 追加欄のすぐ下の 1 行。開始側に「並べ直す」、終了側に「完了タスクを削除」を、どちらも `muted-text` の Label で置く。件数は置かない。
- 使えない操作は薄くして同じ位置に残し、状態が変わっても配置を動かさない。

### Switch

- オンは墨の塗りに反転色のつまみ。オフは塗りなしで、`control-border` の輪郭と同じ色のつまみ。どちらの状態も地に対して 3:1 を保つ。iOS は標準の Toggle を使う。

### 空状態

- アイコン、見出し、補助文を中央にそろえる。アイコンは囲わない。丸で囲むとボタンに見える。

### Auth

- 1 枚の面に、ロゴとアプリ名、終了側に言語の選択、ログイン / サインアップの切り替え、入力欄、確定ボタンを置く。
- 幅いっぱいの Primary は確定だけ。「パスワードを忘れた」「ログインに戻る」は Ghost にする。

### Add Task Input（固有部品）

- リストの先頭に常に置く。白 92% の地で、リストの色がわずかに透ける。
- 文字を入れたときだけ、終了側に送信ボタンが回りながら現れる。

### Calendar

- 日付は円。今日は `control-border` の輪、選択中は墨の塗り。日付の下に、その日のタスクが属するリストの丸を並べる。
- 色なしのリストは、塗りではなく輪で示す。

### Sheets / Dialogs

- 作成・編集・共有は sheet。狭い画面は下端から、40rem 以上は中央に出す。先頭にタイトルと閉じる、下端に幅いっぱいの確定ボタン。
- 確認だけは dialog（最大 26rem、角丸 16px）。

### 動き

- 入る動きは 0.16〜0.32 秒、`cubic-bezier(0.22, 1, 0.36, 1)`。sheet と dialog が出る動きは入る動きより短く、`cubic-bezier(0.3, 0, 0.8, 0.15)`。
- 状態が変わったところだけを動かす。完了のチェックは描き、件数は数字だけを回し、離れたリストへは途中を見せずに切り替える。
- 弾むのは、押したものが戻るとき、スイッチのつまみ、完了の丸、送信ボタンだけ。
- 動きを減らす設定では、アニメーションと押下の縮小をすべて止める。

## Do's and Don'ts

### Do:

- **Do** 色相は利用者が選んだリストの色に任せ、UI は墨の濃淡 (`ink`、`muted-text` 64%、`muted-icon` 50%) で組み立てる。
- **Do** 階層は `desk` (#f9fafb) と `surface` (#ffffff) の差と余白で示す。
- **Do** 操作領域を 44px 以上、タスク行の部品は 48px 四方にする。
- **Do** 角丸 12px・影なしをボタン、入力欄、カードの標準にする。
- **Do** 文字は 4.5:1、アイコンと枠線は 3:1 を、ライト、ダーク、リストの 6 色すべてで満たす。
- **Do** 選択中は地の色に加えて、太さや `aria-current` でも示す。
- **Do** 戻る・並び替え・sheet のドラッグは各 OS の標準の操作を使う。

### Don't:

- **Don't** 多機能な業務ツール風にしない。密なツールバー、多数のバッジ、ステータスごとの色分け、入れ子のパネルを置かない。
- **Don't** ゲーム的な演出をしない。紙吹雪、連続記録、ポイント、マスコットで完了をあおらない。
- **Don't** 装飾的な SaaS 風にしない。グラデーション、ガラス風の半透明カード、発光、飾りのアクセント色を使わない。
- **Don't** 紙や文具を模写しない。紙の質感、罫線、めくれ、影付きの付箋を描かない。
- **Don't** ボタン、入力欄、カード、行に影を付けない。
- **Don't** 完了や無効を、行全体の不透明度を下げて示さない。
- **Don't** 色だけで意味を伝えない。リストの丸には必ずリスト名を、エラーには文章を添える。
- **Don't** タスク行とリスト行に、横スワイプ操作や長押しメニューを付けない。
