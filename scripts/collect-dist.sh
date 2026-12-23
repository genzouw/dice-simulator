#!/usr/bin/env bash
# 配信するファイルを dist/ に集める。page-check はここを検証し、deploy はここを S3 へ同期する。
# リポジトリのルートで実行する。
#
# 以前はリポジトリ全体を sync し、CI 設定などを --exclude で落としていたが、
# 除外の書き忘れがそのまま公開に直結する (拒否リストの失敗モード)。
# 配信するファイルを明示して集める方式なら、新しく増えたファイルは
# 既定で公開されない。
#
# dice-with-a-six.png は index.html / main.js から参照されておらず
# (og:image も favicons/android-chrome-512x512.png を指している)、GitHub の
# social preview にも使われていない未使用ファイルのため配信対象に
# 含めない。
set -euo pipefail

mkdir -p dist
cp index.html main.js dist/
cp -R favicons dist/
