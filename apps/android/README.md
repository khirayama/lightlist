# Lightlist Android

```sh
just android emulator       # emulator を起動（既定は Pixel_9_API_35）
just android run            # build して接続中の端末・emulator へ上書きインストール・起動
just android check          # lint + debug APK
just android build-release  # 内部確認用 release APK（app/build/outputs/apk/release/app-release.apk）
just android bundle         # Google Play 提出用 AAB（app/build/outputs/bundle/release/app-release.aab）を作って署名を検証
just android upload         # Play へアップロード（既定は closed testing の alpha track）
```

署名情報の管理は [docs/release-android.md](../../docs/release-android.md) を参照する（keystore のパスと alias は `apps/android/.env.local`、パスワードは login Keychain）。
