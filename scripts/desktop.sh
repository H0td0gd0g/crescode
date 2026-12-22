#!/usr/bin/env bash
# Crescode as a desktop app on Linux. Opening it starts the server; closing the window stops it.
#
#   scripts/desktop.sh install     adds the icon to the menu and the desktop (again after an update)
#   scripts/desktop.sh uninstall   removes the icon; designs are kept
#   scripts/desktop.sh [open]      what a click on the icon does
#   scripts/desktop.sh stop        stops the server
set -euo pipefail
here=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
data="${XDG_DATA_HOME:-$HOME/.local/share}/crescode"
menu="${XDG_DATA_HOME:-$HOME/.local/share}/applications/crescode.desktop"
desktop_dir=$(xdg-user-dir DESKTOP 2>/dev/null || true)
compose() { docker compose --project-directory "$here" "$@"; }

case "${LC_ALL:-${LC_MESSAGES:-${LANG:-}}}" in
  ja*)
    no_docker='Dockerに接続できません。Dockerが動いているか確認してください。'
    no_start='起動できませんでした。詳しくは次のファイルを見てください:'
    no_stop='停止できませんでした。詳しくは次のファイルを見てください:'
    no_browser='Google ChromeかChromiumが必要です。' ;;
  *)
    no_docker='Cannot connect to Docker. Check that it is running.'
    no_start='Could not start. For details, see:'
    no_stop='Could not stop. For details, see:'
    no_browser='Google Chrome or Chromium is needed.' ;;
esac
fail() {
  echo "$1" >&2
  notify-send -i "$here/frontend/public/icon-192.png" Crescode "$1" 2>/dev/null || true
  exit 1
}

find_browser() {
  local name
  for name in google-chrome-stable google-chrome chromium chromium-browser microsoft-edge brave-browser; do
    command -v "$name" && return
  done
  fail "$no_browser"
}

stop() { compose stop >"$data/desktop.log" 2>&1 || fail "$no_stop $data/desktop.log"; }

# A profile of its own keeps the window apart from normal browsing, so its closing can be noticed.
window() {
  "$browser" --app="http://$(compose port app 8000)/" --user-data-dir="$data/window" --class=Crescode \
    --no-first-run --no-default-browser-check --disable-background-mode \
    --disable-background-networking --disable-component-update --disable-sync >/dev/null 2>&1 9>&-
}

open() {
  local browser
  browser=$(find_browser)
  exec 9>"$data/lock"
  if ! flock -n 9; then
    # Already open: show another window. Otherwise it is starting or stopping, so wait for that.
    if [ -L "$data/window/SingletonLock" ]; then window; return; fi
    flock -w 60 9 || return 0
  fi
  docker info >/dev/null 2>&1 || fail "$no_docker"
  compose up -d --wait >"$data/desktop.log" 2>&1 9>&- || fail "$no_start $data/desktop.log"
  window || true
  stop
}

entry() {
  cat <<END
[Desktop Entry]
Type=Application
Name=Crescode
Comment=Draw program designs and track progress
Comment[ja]=プログラムの設計図を描き、進捗を管理する
Exec="$here/scripts/desktop.sh" open
Icon=$here/frontend/public/icon-512.png
Terminal=false
Categories=Development;
StartupWMClass=Crescode
Actions=stop;

[Desktop Action stop]
Name=Stop
Name[ja]=停止
Exec="$here/scripts/desktop.sh" stop
END
}

install_icon() {
  find_browser >/dev/null
  compose build
  mkdir -p "$(dirname "$menu")"
  entry >"$menu"
  if [ -d "$desktop_dir" ] && [ "$desktop_dir" != "$HOME" ]; then
    local icon="$desktop_dir/crescode.desktop"
    install -m 755 "$menu" "$icon"
    # Xfce and GNOME ask before starting an icon they do not know.
    gio set -t string "$icon" metadata::xfce-exe-checksum "$(sha256sum "$icon" | cut -d' ' -f1)" 2>/dev/null || true
    gio set "$icon" metadata::trusted true 2>/dev/null || true
  fi
  update-desktop-database "$(dirname "$menu")" 2>/dev/null || true
}

mkdir -p "$data"
case "${1:-open}" in
  open) open ;;
  stop) stop ;;
  install) install_icon ;;
  uninstall) rm -f "$menu" "${desktop_dir:-$data}/crescode.desktop" ;;
  *) sed -n '2,7s/^# \{0,1\}//p' "$0" >&2; exit 2 ;;
esac
