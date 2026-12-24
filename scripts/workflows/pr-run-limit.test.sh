#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "$0")/../.." && pwd)"
script="$root/scripts/workflows/pr-run-limit.sh"
tmpdir="$(mktemp -d)"
trap 'rm -rf "$tmpdir"' EXIT

fail() {
  echo "FAIL: $*" >&2
  exit 1
}

# Три завершённых прогона PR #10 и текущая четвёртая попытка исчерпывают бюджет.
cat >"$tmpdir/exhausted.json" <<'EOF'
{
  "workflow_runs": [
    {"id": 1, "display_title": "grok #10", "status": "completed", "conclusion": "success", "run_attempt": 1},
    {"id": 2, "display_title": "grok #10", "status": "completed", "conclusion": "timed_out", "run_attempt": 1},
    {"id": 3, "display_title": "grok #10", "status": "completed", "conclusion": "cancelled", "run_attempt": 1},
    {"id": 4, "display_title": "grok #10", "status": "completed", "conclusion": "skipped", "run_attempt": 1},
    {"id": 5, "display_title": "grok #11", "status": "completed", "conclusion": "success", "run_attempt": 1}
  ]
}
EOF

output="$(
  bash "$script" \
    --is-pr true \
    --number 10 \
    --run-id 99 \
    --run-attempt 1 \
    --max-requests 3 \
    --runs-file "$tmpdir/exhausted.json"
)"
echo "$output" | grep -q 'attempts=4' || fail "expected 4 attempts, got: $output"
echo "$output" | grep -q 'exhausted=true' || fail "expected exhausted budget, got: $output"

# Повторный запуск того же run учитывает run_attempt.
output="$(
  bash "$script" \
    --is-pr true \
    --number 10 \
    --run-id 1 \
    --run-attempt 2 \
    --max-requests 3 \
    --runs-file "$tmpdir/exhausted.json"
)"
echo "$output" | grep -q 'attempts=4' || fail "re-run should count previous attempts, got: $output"
echo "$output" | grep -q 'exhausted=true' || fail "re-run should exhaust budget, got: $output"

# Обычный issue предел не тратит.
output="$(
  bash "$script" \
    --is-pr false \
    --number 2 \
    --run-id 7 \
    --run-attempt 1 \
    --max-requests 3
)"
echo "$output" | grep -q 'attempts=0' || fail "issue should ignore budget, got: $output"
echo "$output" | grep -q 'exhausted=false' || fail "issue should not exhaust budget, got: $output"

echo "pr-run-limit tests passed"
