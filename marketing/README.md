# Lightlist ストア素材

日本語と英語のストア用静止画、App Preview と SNS 動画を制作する。完成ファイルは `output/Lightlist.zip` にまとめる。提出物だけを収録し、撮影用ソース、キャッシュ、確認用画像は含めない。

| 出力先 | 内容 |
| --- | --- |
| `output/store/iphone-{ja,en}/` | iPhone 用 1290 × 2796 PNG、各7枚 |
| `output/store/ipad-{ja,en}/` | iPad 用 2064 × 2752 PNG、各7枚 |
| `output/video/Phone-{ja,en}.mp4` | iPhone App Preview、886 × 1920 |
| `output/video/Pad-{ja,en}.mp4` | iPad App Preview、1200 × 1600 |
| `output/video/Social-{ja,en}.mp4` | 縦型 SNS、1080 × 1920 |
| `output/qa/` | 端末・言語別の一覧と動画から抽出した18時点のフレーム |

全動画は24秒、30 fps。App Preview はアプリ操作映像と補足字幕で構成し、サインインと連携設定の条件を明示。H.264 High Level 4.0、目標11 Mbps、AAC 48 kHz ステレオ、目標256 kbps で出力する。App Store Connect のポスターフレームは、仕事のリストに見積もりのタスクが加わった **6秒付近** が候補。提出時に [静止画](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications)・[動画の仕様](https://developer.apple.com/help/app-store-connect/reference/app-information/app-preview-specifications)・[ガイドライン](https://developer.apple.com/app-store/app-previews/) を確認する。

## 既存素材で再生成する

リポジトリのルートから実行。検証環境は Apple Silicon の macOS、Node.js 26、npm。依存関係は marketing に置く。Remotion が同梱する FFmpeg と ffprobe、macOS の zip、unzip を使用する。

```sh
rtk npm --prefix marketing ci
rtk npm --prefix marketing exec -- playwright install chromium
rtk npm --prefix marketing run release
```

`release` は静的検査、静止画、動画、ファイルの検査と ZIP 化だけを行う。ストアへのアップロードやアプリの配信は行わない。Remotion の利用条件は [公式ライセンス](https://www.remotion.dev/docs/license) を参照する。

```sh
rtk npm --prefix marketing run stills
rtk npm --prefix marketing run films -- Phone-ja Social-ja
rtk npm --prefix marketing run package
rtk npm --prefix marketing run dev
```

Studio は [Social-ja](http://localhost:3017/Social-ja) などを開いて再生する。Day と Grocery は承認時の試作。完成版は Social、Phone、Pad から選ぶ。LAN で確認する場合は別ターミナルで `rtk npm --prefix marketing run gallery` を起動し、表示されたアドレスを開く。en0 の IPv4、ポート 3018 に配信用の34ファイルと ZIP を公開する。認証がないため信頼できる LAN 内で使用し、終了は Ctrl+C。

## アプリ更新後の撮影

Xcode、iOS Simulator、XcodeGen、just、Firebase CLI とエミュレータを使う。リポジトリの iOS テスト設定と Debug 用 Firebase plist を用意する。iPhone 15 Pro Max と iPad Pro 13 インチ M5 のシミュレータを新規作成し、撮影後に削除する。既存のシミュレータは使わない。Firebase のテスト用ポートと 18746 を空ける。

```sh
rtk just firebase build
rtk npm --prefix marketing run capture:all
rtk npm --prefix marketing run release
```

単独での再撮影例は `rtk env DEMO_LANG=en DEMO_DEVICE=ipad npm --prefix marketing run capture`。通常は毎回ビルドする。アプリとテストが同じ場合は `-- --reuse-build` を末尾に追加できる。

- `scripts/capture.sh` が `.capture/` にアプリの作業用コピーを作り、既存 UI テストのログイン部分に `scripts/flow.swift` をつなぐ。ログイン手順やアクセシビリティ名の変更時はこの処理を確認する。作業用コピーには開発用設定が含まれるため共有しない。
- `scripts/demo.mjs` はローカルエミュレータにデモデータを用意し、MCP の add_task と add_reminder を呼び出す。外部の AI サービスとは通信しない。MCP では日付を独立した引数として指定する。通知の配信は撮影しない。
- `assets/screenshots/` と `assets/recordings/` に端末と言語ごとに保存する。日付は撮影日基準。再撮影ではスワイプや入力の時刻が変わるため、`rtk npm --prefix marketing run timing` を実行し、Studio と確認画像で字幕と操作を照合する。
- `video/src/scenes/Footage.tsx` の timing はリスト、共有、入力の再生速度とリマインダーの開始秒。シーンの境界とカレンダー開始位置は `video/src/compositions/Film.tsx` にある。音楽は Sound で制作したオリジナルのインストゥルメンタルを編集して使用。
- コピーは `design/copy/store.json` と `film.json`、共通スタイルは `design/tokens/style.css`。書体とロゴは npm ci 時に共有資産からコピーする。更新時は `rtk npm --prefix marketing run prepare` を使う。

## Web LP への反映

日英の iPhone・iPad キャプチャと Social 動画を生成後、marketing ディレクトリで `npm run landing` を実行します。3 枚のリスト、カレンダー、動画を `../apps/web/public/showcase/{ja,en}/` にコピーし、共有ロケールの見出しから OGP 画像も生成します。Web のビルドは marketing の依存や中間成果物を必要としません。
