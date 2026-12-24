#!/usr/bin/env bash
# Достаёт номера issue и pull request из текста: #12, issues/12, pull/12.
set -euo pipefail

grep -oE '#[0-9]+|issues/[0-9]+|pull/[0-9]+' | grep -oE '[0-9]+' | sort -un
