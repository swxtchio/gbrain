#!/usr/bin/env bash
# Focused fork merge gate (swxtchio/gbrain#38). Run the broader upstream
# verification separately. Every listed suite is required.
set -uo pipefail
cd "$(dirname "$0")/.."

REQUIRED_LANES=(
  test/minions.test.ts
  test/migrations-v128.test.ts
  test/extract-facts-phase.test.ts
  test/extract-facts-stable-identity.test.ts
  test/extract-facts-unfenced-rows.test.ts
  test/extract-facts-reconcile-drain.test.ts
  test/cycle-synthesize-daily-cap.test.ts
  test/cycle-job-retention.serial.test.ts
  test/extract-facts-discovery.test.ts
)

rc=0
for lane in "${REQUIRED_LANES[@]}"; do
  if [ ! -f "$lane" ]; then
    echo "merge-gate: REQUIRED lane file missing: $lane" >&2
    rc=1
    continue
  fi
  echo "merge-gate: bun test $lane"
  bun --no-env-file test --timeout=60000 "$lane" || rc=1
done

for check in check:function-size check:source-config-leak; do
  echo "merge-gate: bun run $check"
  bun run "$check" || rc=1
done

if [ "$rc" -ne 0 ]; then
  echo "merge-gate: FAILED" >&2
  exit 1
fi
echo "merge-gate: all lanes green"
