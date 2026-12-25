#!/usr/bin/env bash
set -euo pipefail

ROOT="${1:-$(git rev-parse --show-toplevel)}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT"

fail() {
  printf 'agent-compat: %s\n' "$*" >&2
  exit 1
}

check_agents_pair() {
  local dir="$1"
  local agents="${dir:+$dir/}AGENTS.md"
  local claude="${dir:+$dir/}CLAUDE.md"
  [[ -f "$agents" && ! -L "$agents" ]] || fail "$agents must be the canonical regular file"
  [[ -s "$agents" ]] || fail "$agents must not be empty"
  [[ -L "$claude" ]] || fail "$claude must be a symbolic link"
  [[ "$(readlink "$claude")" == "AGENTS.md" ]] || fail "$claude must point to AGENTS.md"
  [[ -r "$claude" ]] || fail "$claude link is broken"
}

check_agents_pair ""

shopt -s nullglob
service_dirs=(services/*/)
shopt -u nullglob
(( ${#service_dirs[@]} > 0 )) || fail "services/ must contain service directories"
for service_dir in "${service_dirs[@]}"; do
  check_agents_pair "${service_dir%/}"
done

if [[ -f .github/copilot-instructions.md ]]; then
  grep -q 'AGENTS.md' .github/copilot-instructions.md ||
    fail ".github/copilot-instructions.md must reference AGENTS.md"
fi

if [[ -e .agents/skills || -e .claude/skills || -L .claude/skills ]]; then
  [[ -d .agents/skills ]] || fail ".agents/skills must be the canonical skill directory"
  [[ -L .claude/skills ]] || fail ".claude/skills must be a symbolic link"
  [[ "$(readlink .claude/skills)" == "../.agents/skills" ]] ||
    fail ".claude/skills must point to ../.agents/skills"
  [[ -d .claude/skills ]] || fail ".claude/skills link is broken"

  skill_count=0
  while IFS= read -r skill_file; do
    skill_count=$((skill_count + 1))
    skill_dir="$(basename "$(dirname "$skill_file")")"
    name="$(awk '
      NR == 1 && $0 == "---" { frontmatter = 1; next }
      frontmatter && $0 == "---" { exit }
      frontmatter && /^name:[[:space:]]*/ {
        sub(/^name:[[:space:]]*/, "")
        gsub(/^["'"'"']|["'"'"']$/, "")
        print
        exit
      }
    ' "$skill_file")"
    [[ -n "$name" ]] || fail "$skill_file is missing frontmatter name"
    [[ "$name" == "$skill_dir" ]] ||
      fail "$skill_file name '$name' does not match directory '$skill_dir'"
    description="$(awk '
      NR == 1 && $0 == "---" { frontmatter = 1; next }
      frontmatter && $0 == "---" { exit }
      frontmatter && /^description:[[:space:]]*/ {
        sub(/^description:[[:space:]]*/, "")
        gsub(/^["'"'"']|["'"'"']$/, "")
        print
        exit
      }
    ' "$skill_file")"
    [[ -n "$description" ]] || fail "$skill_file is missing frontmatter description"
  done < <(find -L .agents/skills -mindepth 2 -maxdepth 2 -name SKILL.md -type f | sort)
  (( skill_count > 0 )) || fail ".agents/skills does not contain any SKILL.md"
fi

new_service_skill=".agents/skills/new-service/SKILL.md"
if [[ -f "$new_service_skill" ]]; then
  node "$SCRIPT_DIR/check-new-service-skill.mjs" "$new_service_skill" ||
    fail "new-service template choice contract is invalid"
fi

printf 'agent-compat: ok (%s)\n' "$(basename "$ROOT")"
