#!/bin/sh
# MVP: uchala ilovani bitta domenga yig'ish — mijoz "/", hamkor "/partner", admin "/admin", API "/api"
set -e
cd "$(dirname "$0")/.."
OUT="$PWD/deploy/public"
rm -rf "$OUT" && mkdir -p "$OUT"
(cd mobile && EXPO_PUBLIC_API_URL=/api npx expo export -p web --output-dir "$OUT/client" --clear)
(cd partner && EXPO_PUBLIC_API_URL=/api EXPO_BASE_URL=/partner npx expo export -p web --output-dir "$OUT/partner" --clear)
(cd admin && VITE_API=/api npx vite build --base /admin/ --outDir "$OUT/admin" --emptyOutDir)
echo "Tayyor: $OUT"
