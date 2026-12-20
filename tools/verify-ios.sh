#!/bin/bash
# Build a signed Release configuration for inspection only. No installation or registration.
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
mkdir -p .local
scratch=$(mktemp -d "$PWD/.local/release-ios.XXXXXX")
trap 'rm -rf "$scratch"' EXIT
cd frontend
mkdir -p "$scratch/ios"
cp -R ios/App "$scratch/ios/App"
ln -s "$PWD/node_modules" "$scratch/node_modules"
project="$scratch/ios/App"
case "${1:-local}" in
  local) api=https://localhost:18773/api/v1 ;;
  production) api=https://movetogether.axeyx.com/api/v1 ;;
  *) echo 'Expected local or production' >&2; exit 2 ;;
esac
VITE_API_BASE_URL="$api" node_modules/.bin/vite build --outDir "$project/App/public" --emptyOutDir
# Supply the same static config as Capacitor if no prior local sync has run.
if [[ ! -f "$project/App/capacitor.config.json" ]]; then
    echo 'Run npx cap sync ios after building the client first.' >&2
    exit 1
fi
xcodebuild -project "$project/App.xcodeproj" -scheme App -configuration Release \
  -destination 'generic/platform=iOS' -derivedDataPath "$scratch/derived" build -quiet
bundle="$scratch/derived/Build/Products/Release-iphoneos/App.app"
test "$(plutil -extract UIDeviceFamily json -o - "$bundle/Info.plist")" = '[1]'
test -f "$bundle/Capacitor_Capacitor.bundle/PrivacyInfo.xcprivacy"
codesign --verify --deep --strict "$bundle"
codesign -d --entitlements :- "$bundle" > "$scratch/entitlements.plist" 2>/dev/null
/usr/libexec/PlistBuddy -c 'Print :com.apple.developer.applesignin:0' "$scratch/entitlements.plist" | grep -qx Default
/usr/libexec/PlistBuddy -c 'Print :com.apple.developer.declared-age-range' "$scratch/entitlements.plist" | grep -qx true
if grep -aErq 'JournalDevelopmentCA|JournalDevelopmentHost|local-browser|fixture:alex|fixture\.php|FJ_TARGET|BEGIN PRIVATE KEY' "$bundle"; then
    echo 'Unexpected development marker in app bundle' >&2
    exit 1
fi
grep -rFq "$api" "$bundle/public"
echo "Verified signed iOS Release configuration, Apple sign-in and age range entitlements and packaged assets for $api."
