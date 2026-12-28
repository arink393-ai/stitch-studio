#!/bin/bash
cd "$(dirname "$0")" || exit 1
if ! command -v python3 >/dev/null; then echo "這台電腦沒有 Python 3，請先安裝：https://www.python.org/downloads/"; read -r -p "按 Enter 關閉"; exit 1; fi
python3 tools/wireless.py || read -r -p "按 Enter 關閉"
