#!/bin/zsh
set -euo pipefail
cd "${0:A:h:h}"
DEMO_LANG=ja DEMO_DEVICE=iphone zsh scripts/capture.sh
for target in iphone-en ipad-ja ipad-en; do
  DEMO_LANG=${target#*-} DEMO_DEVICE=${target%-*} zsh scripts/capture.sh --reuse-build
done
