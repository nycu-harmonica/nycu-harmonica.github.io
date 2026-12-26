#!/usr/bin/env bash
# Run every check from .github/workflows/deploy.yml on a private copy, so ./public stays absent.
set -uo pipefail
root=/tmp/bmhc-review repo=$(git -C "$(dirname "$0")" rev-parse --show-toplevel)
export PATH=$root/bin:$PATH
rm -rf "$root/ci" && mkdir "$root/ci"
(cd "$repo" && git ls-files -co --exclude-standard -z | while IFS= read -r -d '' f; do [[ -e $f ]] && printf '%s\0' "$f"; done | tar --null -T - -c) | tar -x -C "$root/ci"
cd "$root/ci" && "$root/bin/hugo" --gc --minify --quiet --baseURL "https://harmonica.nycu.club/" --cacheDir "$root/hugo-cache" || exit 1
pids=()
for check in "python3 scripts/test_sync_observe.py" "python3 scripts/test_sync_club_feeds.py" "python3 scripts/test_sync_sheet.py" "node scripts/test_observe_updates.js" "node scripts/test_sheet_live.js" "node scripts/test_website_agent.js" "node scripts/test_seo_csr.js" \
  "python3 scripts/check_public_content.py" "python3 scripts/test_portal.py" "python3 scripts/test_discord.py" "python3 scripts/test_join_redirect.py" "python3 scripts/check_seo_outputs.py" "python3 scripts/check_typography.py"; do
  { out=$($check 2>&1) && echo "ok   $check" || { echo "FAIL $check"; echo "$out" | tail -8; exit 1; }; } & pids+=($!)
done
status=0; for pid in "${pids[@]}"; do wait "$pid" || status=1; done; exit $status
