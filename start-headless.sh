#!/usr/bin/env bash
# Run a script with HEADLESS=false inside Xvfb (virtual display).
# Useful on servers without a real display when you still want the browsers
# to launch in full UI mode (e.g. to record/screenshot real Chromium frames).
#
# Usage:  ./start-headless.sh [stresstestNexcloud.js]
#         CALL_URL=https://nc.example.com/call/abc ./start-headless.sh
set -euo pipefail
script="${1:-stresstestNexcloud.js}"
HEADLESS=false exec xvfb-run --auto-servernum --server-args='-screen 0 1920x1080x24' node "$script"
