# Lightlist iOS

```sh
just ios simulator      # simulator を起動して DeviceHub で表示（既定は iPhone 17）
just ios run            # build して起動中の simulator へインストール・起動（複数起動中は名前か UDID を指定）
just ios check          # lint + Debug / Release build（simulator）
just ios archive        # App Store 提出用 IPA（build-archive/export/Lightlist.ipa）を作って署名を検証
just ios upload         # App Store Connect へアップロード
```

Firebase の `GoogleService-Info.plist` は `Lightlist/Resources/Firebase/{Debug,Release}/` に置く（gitignore 対象）。提出手順は [docs/release-ios.md](../../docs/release-ios.md) を参照する。
