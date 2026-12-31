#!/bin/zsh
set -euo pipefail
cd "${0:A:h:h}"
export DEMO_LANG=${DEMO_LANG:-ja} DEMO_DEVICE=${DEMO_DEVICE:-iphone}
base=$PWD
root=$base:h
scratch=$base/.capture
ios=$scratch/apps/ios
if [[ ${1:-} != --reuse-build ]]; then
  mkdir -p "$ios/Tests/UI"
  rm -rf "$ios/Lightlist" "$ios/Tests/Unit"
  ln -sfn "$root/shared" "$scratch/shared"
  cp -R ../apps/ios/{Lightlist,project.yml,license_plist.yml,Justfile} "$ios/"
  cp -R ../apps/ios/Tests/Unit "$ios/Tests/"
  sed '/^        try signIn(app, email: email)$/q' ../apps/ios/Tests/UI/AppFlowTests.swift > "$ios/Tests/UI/AppFlowTests.swift"
  sed -i '' 's/locales\["ja"\]/locales[ProcessInfo.processInfo.environment["DEMO_LANG"] ?? "ja"]/;s/        app.launchArguments = /        let english = ProcessInfo.processInfo.environment["DEMO_LANG"] == "en"\
        app.launchArguments = english ? ["-AppleLanguages", "(en)", "-AppleLocale", "en_US"] : /' "$ios/Tests/UI/AppFlowTests.swift"
  cat scripts/flow.swift >> "$ios/Tests/UI/AppFlowTests.swift"
fi
device='iPhone 15 Pro Max'
if [[ $DEMO_DEVICE == ipad ]]; then device='com.apple.CoreSimulator.SimDeviceType.iPad-Pro-13-inch-M5-12GB'; fi
id=$(xcrun simctl create lightlist-marketing "$device")
trap 'xcrun simctl shutdown "$id" || true; xcrun simctl delete "$id"' EXIT
xcrun simctl bootstatus "$id" -b
xcrun simctl status_bar "$id" override --time 9:41 --batteryState discharging --batteryLevel 100 --wifiBars 3 --cellularBars 4
if [[ ${1:-} != --reuse-build ]]; then
  cd "$ios"
  xcodegen generate
  mkdir -p Lightlist.xcodeproj/project.xcworkspace/xcshareddata/swiftpm
  cp "$root/apps/ios/Lightlist.xcodeproj/project.xcworkspace/xcshareddata/swiftpm/Package.resolved" Lightlist.xcodeproj/project.xcworkspace/xcshareddata/swiftpm/
  xcodebuild -skipPackagePluginValidation -project Lightlist.xcodeproj -scheme Lightlist -configuration Debug -derivedDataPath build -destination "id=$id" CODE_SIGN_IDENTITY="-" ARCHS=arm64 ONLY_ACTIVE_ARCH=YES COMPILER_INDEX_STORE_ENABLE=NO -quiet build-for-testing
fi
cd "$root/firebase"
just with-emulators auth,firestore "node '$base/scripts/record.mjs' '$ios' '$id'"
