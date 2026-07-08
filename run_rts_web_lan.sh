#!/usr/bin/env bash
set -euo pipefail

PORT="${1:-8788}"
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
WEB_DIR="$ROOT_DIR/rts_web"

default_device="$(route -n get default 2>/dev/null | awk '/interface:/{ print $2; exit }')"
lan_ip=""
if [ -n "$default_device" ]; then
  lan_ip="$(ipconfig getifaddr "$default_device" 2>/dev/null || true)"
fi
if [ -z "$lan_ip" ]; then
  lan_ip="$(ipconfig getifaddr en0 2>/dev/null || true)"
fi
if [ -z "$lan_ip" ]; then
  lan_ip="$(ipconfig getifaddr en1 2>/dev/null || true)"
fi
if [ -z "$lan_ip" ]; then
  lan_ip="$(ifconfig | awk '/inet / && $2 !~ /^127\./ { print $2; exit }')"
fi

echo "RTS Web LAN server"
echo "Directory: $WEB_DIR"
echo "Local:     http://127.0.0.1:$PORT/"
if [ -n "$lan_ip" ]; then
  echo "LAN:       http://$lan_ip:$PORT/"
else
  echo "LAN:       check this Mac's local network IP, then open http://<IP>:$PORT/"
fi
echo "Stop with Ctrl-C."
echo

python3 -m http.server "$PORT" --bind 0.0.0.0 --directory "$WEB_DIR"
