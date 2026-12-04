#!/usr/bin/env bash
# 生成占位图标（ImageMagick 6，命令名是 convert 不是 magick）。
#
# 用法：bash scripts/make-icons.sh
#
# 产物：
#   build/icon.png                 512x512 圆角深色底 + 白色 G（打包用）
#   build/icon.ico                 Windows 安装包 / 托盘彩色图标
#   resources/icon.png             同上，运行时资源
#   resources/trayIcon.png         16x16 彩色托盘图标（Windows）
#   resources/trayIconUnread.png   16x16 彩色 + 红点
#   resources/trayTemplate.png     16x16 纯黑 + 透明底（macOS 模板图）
#   resources/trayTemplate@2x.png  32x32
#   resources/trayUnreadTemplate.png    16x16 纯黑 G + 实心圆点
#   resources/trayUnreadTemplate@2x.png 32x32
#
# macOS 用模板图（系统自动按菜单栏明暗反色），所以「未读」用形状区分而不是红点：
# 彩色红点只能在明暗两种菜单栏里选一边可读。

set -euo pipefail

cd "$(dirname "$0")/.."

FONT="${FONT:-DejaVu-Sans-Bold}"
BG="#1c1c1e"
FG="#ffffff"
DOT="#ff3b30"

mkdir -p build resources

# --- 应用主图标 512x512 -------------------------------------------------------
convert -size 512x512 xc:none \
  -fill "$BG" -draw "roundrectangle 0,0 511,511 110,110" \
  -gravity center -font "$FONT" -pointsize 320 -fill "$FG" \
  -annotate +0+10 "G" \
  build/icon.png

convert build/icon.png -define icon:auto-resize=256,128,64,48,32,16 build/icon.ico
convert build/icon.png -resize 512x512 resources/icon.png

# --- macOS 模板图：纯黑 + alpha，不能有彩色 ----------------------------------
convert -size 16x16 xc:none \
  -gravity center -font "$FONT" -pointsize 15 -fill black \
  -annotate +0+1 "G" \
  resources/trayTemplate.png

convert -size 32x32 xc:none \
  -gravity center -font "$FONT" -pointsize 30 -fill black \
  -annotate +0+2 "G" \
  resources/trayTemplate@2x.png

# 未读版本：G + 右下角实心圆点（模板图，同样被系统染色）
convert resources/trayTemplate.png \
  -fill black -draw "circle 13,13 13,10" \
  resources/trayUnreadTemplate.png

convert resources/trayTemplate@2x.png \
  -fill black -draw "circle 26,26 26,20" \
  resources/trayUnreadTemplate@2x.png

# --- Windows 彩色托盘图标：白 G + 红点 ---------------------------------------
convert -size 16x16 xc:none \
  -gravity center -font "$FONT" -pointsize 15 -fill "$FG" \
  -annotate +0+1 "G" \
  resources/trayIcon.png

convert resources/trayIcon.png \
  -fill "$DOT" -draw "circle 13,13 13,10" \
  resources/trayIconUnread.png

# --- 校验 --------------------------------------------------------------------
for file in \
  build/icon.png build/icon.ico resources/icon.png \
  resources/trayTemplate.png resources/trayTemplate@2x.png \
  resources/trayUnreadTemplate.png resources/trayUnreadTemplate@2x.png \
  resources/trayIcon.png resources/trayIconUnread.png
do
  identify -format '%f %wx%h\n' "$file"
done
