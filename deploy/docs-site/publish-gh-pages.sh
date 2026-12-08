#!/usr/bin/env bash
# Publishes the video and user guide to GitHub Pages:
#   https://<owner>.github.io/<repo>/mobile_app/
# The gh-pages branch holds one folder per project; this script only replaces mobile_app/.
#
# Usage (from anywhere in the repo, with push rights to origin):
#   bash deploy/docs-site/publish-gh-pages.sh
set -euo pipefail

ROOT=$(git rev-parse --show-toplevel)
PROJECT=mobile_app
BRANCH=gh-pages
WT=$(mktemp -d)

bash "$ROOT/deploy/docs-site/build.sh" >/dev/null

git -C "$ROOT" fetch -q origin "$BRANCH" 2>/dev/null || true
if git -C "$ROOT" show-ref -q "refs/remotes/origin/$BRANCH"; then
  git -C "$ROOT" worktree add -q -B "$BRANCH" "$WT" "origin/$BRANCH"
else
  git -C "$ROOT" worktree add -q --detach "$WT"
  git -C "$WT" checkout -q --orphan "$BRANCH"
  git -C "$WT" rm -rq --cached . && find "$WT" -mindepth 1 -maxdepth 1 ! -name .git -exec rm -rf {} +
fi
trap 'git -C "$ROOT" worktree remove --force "$WT"' EXIT

rm -rf "$WT/$PROJECT"
cp -r "$ROOT/deploy/docs-site/dist" "$WT/$PROJECT"
touch "$WT/.nojekyll" # serve files as they are (no Jekyll, keeps .md downloads)

if [ ! -f "$WT/index.html" ]; then
  cat > "$WT/index.html" <<'EOF'
<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex, nofollow">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>Project docs</title>
<style>body{font:16px/1.6 system-ui,sans-serif;max-width:720px;margin:48px auto;padding:0 24px;color:#1d2420}a{color:#1F4D3A}</style>
</head><body><h1>Project docs</h1><ul>
<li><a href="mobile_app/">Mobile App: GrünERP Field (video and user guide)</a></li>
</ul></body></html>
EOF
fi

cd "$WT"
git add -A
if git diff --cached --quiet; then
  echo "Nothing changed on $BRANCH"
else
  git commit -qm "docs: publish $PROJECT video and user guide"
  git push -q origin "HEAD:$BRANCH"
  echo "Pushed $BRANCH"
fi
