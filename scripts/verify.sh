#!/usr/bin/env bash
# 一键跑完 bootstrap 的全部质量门。
#
#   bash scripts/verify.sh
#
# 依次：生成图标 → 安装依赖 → typecheck → lint → test → build。
# 任何一步失败都会立刻退出（set -e），并把该步之前的输出留在终端里。

set -euo pipefail

cd "$(dirname "$0")/.."

step() {
  printf '\n\033[1m=== %s ===\033[0m\n' "$1"
}

step "1/6 生成图标 (ImageMagick convert)"
bash scripts/make-icons.sh

step "2/6 pnpm install"
pnpm install

step "3/6 pnpm typecheck"
pnpm typecheck

step "4/6 pnpm lint"
pnpm lint

step "5/6 pnpm test"
pnpm test

step "6/6 pnpm build"
pnpm build

step "electron 二进制自检"
pnpm exec electron --version

printf '\n\033[32m全部通过\033[0m\n'
