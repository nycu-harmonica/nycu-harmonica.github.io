#!/usr/bin/env bash
# Build one de-identified version of the site and serve it on 127.0.0.1.
#   docs/design-review/tools/build.sh baseline origin/main 8411
#   docs/design-review/tools/build.sh new WORKTREE 8412
# A git ref is exported with `git archive`; a directory is copied (tracked and
# untracked files). Neither the ref nor the directory is modified.
set -euo pipefail
name=$1 source=$2 port=$3
root=/tmp/bmhc-review
here=$(cd "$(dirname "$0")" && pwd)
repo=$(git -C "$here" rev-parse --show-toplevel)
src=$root/src/$name
rm -rf "$src" "$root/build/$name"; mkdir -p "$src"
if [[ -d $source ]]; then
  (cd "$source" && git ls-files -co --exclude-standard -z | while IFS= read -r -d '' f; do [[ -e $f ]] && printf '%s\0' "$f"; done | tar --null -T - -c) | tar -x -C "$src"
else
  git -C "$repo" archive "$source" | tar -x -C "$src"
fi
"$root/venv/bin/python" "$here/deidentify.py" source "$src"
"$root/bin/hugo" --gc --minify --quiet -s "$src" -d "$root/build/$name" --cacheDir "$root/hugo-cache"
# The server follows a per-port link, so a port always shows its latest build.
mkdir -p "$root/serve" && ln -sfn "$root/build/$name" "$root/serve/$port"
stamp=$name-$(date +%s%N); echo "$stamp" > "$root/build/$name/build-stamp.txt"
if ! curl -fs -o /dev/null "http://127.0.0.1:$port/"; then
  setsid nohup python3 -m http.server "$port" --bind 127.0.0.1 -d "$root/serve/$port" </dev/null >/dev/null 2>&1 &
  sleep 1
fi
[[ $(curl -fs "http://127.0.0.1:$port/build-stamp.txt") == "$stamp" ]] || { echo "port $port serves another build" >&2; exit 1; }
echo "serving $name at http://127.0.0.1:$port"
