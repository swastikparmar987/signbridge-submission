#!/bin/bash
# Double-click this file to start SignBridge on a Mac.
cd "$(dirname "$0")" || exit 1
clear
echo "SignBridge"
echo "----------"
if command -v python3 >/dev/null 2>&1 && python3 -c 'import sys; sys.exit(0 if sys.version_info >= (3, 10) else 1)' 2>/dev/null; then
  python3 start.py
else
  echo ""
  echo "SignBridge needs Python 3.10 or newer."
  echo "Opening the download page: install it, then double-click this file again."
  open "https://www.python.org/downloads/"
fi
echo ""
read -n 1 -s -r -p "Press any key to close this window."
