set shell := ["zsh", "-cu"]

mod web 'apps/web'
mod ios 'apps/ios'
mod android 'apps/android'
mod firebase

default:
  @just --list --list-submodules

setup:
  just web setup
  just firebase setup

dev:
  #!/usr/bin/env zsh
  set -eu
  stop() { local child; for child in $(pgrep -P $1); do stop $child; done; kill $1 2>/dev/null || true }
  just firebase deploy dev
  trap 'for child in $(pgrep -P $$); do stop $child; done' EXIT INT TERM
  just firebase dev &
  just web dev &
  wait

check:
  just web check
  just firebase check
  just ios check
  just android check

test:
  just web test
  just firebase test
  just ios test
  just android test

audit:
  #!/usr/bin/env zsh
  audit_status=0
  for module in web firebase ios android; do
    just $module audit || audit_status=1
  done
  exit "$audit_status"

release track='alpha':
  #!/usr/bin/env zsh
  set -eu
  [[ "$(git branch --show-current)" == main ]] || { echo "main ブランチで実行してください" >&2; exit 1; }
  just web preflight
  just ios preflight
  just android preflight
  just audit
  just test
  just ios bump
  just android bump
  just firebase build
  just web check
  just ios archive
  just android bundle
  just firebase deploy dev
  just firebase deploy prod
  just web deploy
  just verify-release
  just android upload "{{track}}"
  just ios upload
  echo "配信しました。版数の更新（apps/ios/project.yml・apps/android/gradle.properties）を commit してください"

verify-release:
  #!/usr/bin/env zsh
  set -u
  for attempt in {1..12}; do
    mcp="$(curl -sS --max-time 15 -o /dev/null -w '%{http_code}' -A 'Python-urllib/3.12' -X POST https://lightlist.app/mcp || true)"
    if [[ "$mcp" == 401 ]]; then
      echo "本番の /mcp を確認しました"
      exit 0
    fi
    sleep 5
  done
  echo "確認に失敗しました: /mcp=$mcp（401 を期待）" >&2
  exit 1

screenshots target='all':
  node scripts/generate-store-screenshots.mjs "{{target}}"
