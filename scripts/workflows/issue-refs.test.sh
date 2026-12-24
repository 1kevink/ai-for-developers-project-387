#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "$0")/../.." && pwd)"
script="$root/scripts/workflows/issue-refs.sh"

fail() {
  echo "FAIL: $*" >&2
  exit 1
}

text='Спецификация: #3
Согласование: https://github.com/1kevink/ai-for-developers-project-387/issues/2#issuecomment-8027819683
PR: https://github.com/1kevink/ai-for-developers-project-387/pull/10
Чужой issue: https://github.com/1kevink/ai-for-developers-project-386/issues/9'

output="$(printf '%s\n' "$text" | GITHUB_REPOSITORY=1kevink/ai-for-developers-project-387 bash "$script")"
echo "$output" | grep -qx '2' || fail "expected issue 2 from URL, got: $output"
echo "$output" | grep -qx '3' || fail "expected #3, got: $output"
echo "$output" | grep -qx '10' || fail "expected pull 10 from URL, got: $output"
echo "$output" | grep -qx '9' && fail "foreign repo issue must not become local #9"
echo "$output" | grep -qx '8027819683' && fail "comment id must not be treated as issue number"

echo "issue-refs tests passed"
