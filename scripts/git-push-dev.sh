#!/usr/bin/env bash
set -euo pipefail
cd /home/mars/projects/ahoy-bump-maker

export GIT_AUTHOR_NAME=Lawgics
export GIT_AUTHOR_EMAIL=10945959+Lawgics@users.noreply.github.com
export GIT_COMMITTER_NAME=Lawgics
export GIT_COMMITTER_EMAIL=10945959+Lawgics@users.noreply.github.com

git add web/index.html web/style.css
git commit -m "Remove header subtitle for cleaner wordmark-only branding"
git push origin dev

echo "Pushed dev."
