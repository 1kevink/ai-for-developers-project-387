#!/usr/bin/env bash
# Достаёт номера issue и pull request этого репозитория: #12 и URL текущего трекера.
set -euo pipefail

repo="${GITHUB_REPOSITORY:-1kevink/ai-for-developers-project-387}"
input="$(cat)"

{
  printf '%s\n' "$input" | grep -oE '#[0-9]+' | tr -d '#' || true
  printf '%s\n' "$input" | grep -oE "${repo}/issues/[0-9]+" | sed -E 's|.*/||' || true
  printf '%s\n' "$input" | grep -oE "${repo}/pull/[0-9]+" | sed -E 's|.*/||' || true
} | sort -un
