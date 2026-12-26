#!/usr/bin/env bash
# Build the worktree, photograph it (all states, or an id regex) and lay out boards.
#   docs/design-review/tools/round.sh SET_NAME [id-filter] [port]
set -euo pipefail
name=$1 filter=${2:-} port=${3:-8412}
root=/tmp/bmhc-review
here=$(cd "$(dirname "$0")" && pwd)
"$here/build.sh" "$name" "$(git -C "$here" rev-parse --show-toplevel)" "$port" | tail -1
[[ -n $filter ]] || rm -rf "$root/sets/$name"
node "$here/capture.mjs" "http://127.0.0.1:$port" "$root/sets/$name" "$filter"
rm -rf "$root/boards/$name"
"$root/venv/bin/python" "$here/boards.py" "$root/sets/$name" "$root/boards/$name" | tr '\n' ' '
