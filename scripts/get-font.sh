#!/usr/bin/env bash
set -euo pipefail

mkdir -p "$(dirname "$0")/../assets/fonts"
cd "$(dirname "$0")/../assets/fonts" || exit 1

# 可能的下载地址（尝试多种来源）
urls=(
  "https://raw.githubusercontent.com/googlefonts/noto-cjk/main/Sans/OTF/SimplifiedChinese/NotoSansSC-Regular.otf"
  "https://raw.githubusercontent.com/adobe-fonts/source-han-sans/release/OTF/SimplifiedChinese/SourceHanSansSC-Regular.otf"
  "https://github.com/adobe-fonts/source-han-sans/raw/release/OTF/SourceHanSansSC-Regular.otf"
)

for url in "${urls[@]}"; do
  echo "Trying: $url"
  if command -v curl >/dev/null 2>&1; then
    if curl -fSL -o NotoSansSC-Regular.otf "$url"; then
      echo "Downloaded: assets/fonts/NotoSansSC-Regular.otf"
      exit 0
    fi
  elif command -v wget >/dev/null 2>&1; then
    if wget -O NotoSansSC-Regular.otf "$url"; then
      echo "Downloaded: assets/fonts/NotoSansSC-Regular.otf"
      exit 0
    fi
  fi
done

echo "Automatic download failed. Please manually download a Chinese OTF (e.g. NotoSansSC-Regular.otf) and place it into assets/fonts/ then run the game again."
exit 2
