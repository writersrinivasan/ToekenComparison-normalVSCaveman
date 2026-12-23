#!/bin/bash
# A/B build benchmark: same brief, same model, fresh empty folders.
# Only difference: the Caveman run appends caveman SKILL.md to the system prompt.
#   bash build-benchmark/run.sh               # both
#   ONLY=normal bash build-benchmark/run.sh   # one side
# Env: CLAUDE_BIN (default: claude on PATH), WORK_DIR (default: a new temp dir).
set -u
B="$(cd "$(dirname "$0")" && pwd)"
CL="${CLAUDE_BIN:-claude}"
WORK="${WORK_DIR:-$(mktemp -d)}"
BRIEF="$(cat "$B/brief.txt")"
SKILL="$(cat "$B/caveman-SKILL.md")"

# Keep only the fields the infographic reads (drops session ids and other metadata).
sanitize() {
  node -e '
    const fs = require("fs"); const p = process.argv[1]; const j = JSON.parse(fs.readFileSync(p, "utf8")); const u = j.usage || {};
    fs.writeFileSync(p, JSON.stringify({ model: "claude-opus-5-5", num_turns: j.num_turns, duration_ms: j.duration_ms,
      total_cost_usd: j.total_cost_usd, usage: { input_tokens: u.input_tokens, cache_creation_input_tokens: u.cache_creation_input_tokens,
      cache_read_input_tokens: u.cache_read_input_tokens, output_tokens: u.output_tokens }, result: j.result }, null, 2) + "\n");
  ' "$1"
}

run() { # name, extra args...
  local name="$1"; shift
  rm -rf "$WORK/run-$name"; mkdir -p "$WORK/run-$name"
  (cd "$WORK/run-$name" && "$CL" -p --output-format json --model claude-opus-5-5 --strict-mcp-config \
     --permission-mode acceptEdits \
     --allowedTools "Read,Write,Edit,Glob,Grep,Bash(node:*),Bash(ls:*),Bash(cat:*)" \
     "$@" -- "$BRIEF" > "$B/$name.json" 2> "$B/$name.err") && sanitize "$B/$name.json"
}

[ "${ONLY:-normal}" != caveman ] && run normal &
[ "${ONLY:-caveman}" != normal ] && run caveman --append-system-prompt "$SKILL" &
wait
echo "done (work dirs in $WORK)"
