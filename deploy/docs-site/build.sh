#!/usr/bin/env bash
# Assembles the Render static site for the client docs into deploy/docs-site/dist:
#   /             landing page
#   /video/       walkthrough video page + MP4, subtitles, narration script
#   /user-guide/  user guide
set -euo pipefail

cd "$(dirname "$0")"
rm -rf dist
mkdir -p dist/video dist/user-guide

cp index.html dist/index.html
cp video.html dist/video/index.html
cp ../../docs/video/* dist/video/
cp ../../docs/user-guide/* dist/user-guide/

echo "Docs site assembled:"
find dist -type f | sort
