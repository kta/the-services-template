---
name: check
description: Run the repository verification gate (lint, Knip dependency audit, Terraform validate, typecheck, coverage tests, and E2E traceability) and repair failures until green. Use when verifying changes, fixing broken checks, or preparing a branch for review.
---

# Check — Repository Verification & Repair Loop

Run the full verification gate and resolve every failure without weakening thresholds or safety boundaries.

## Quick Start

```sh
pnpm check
```

`pnpm check` runs five sequential gates:
1. `pnpm run lint` — Biome format/lint + `node scripts/check-tauri-boundary.mjs`
2. `pnpm run deps:check` — Knip unused/undeclared dependency audit
3. `pnpm run infra:check` — Terraform format, backend-less init, and validate
4. `pnpm run typecheck` — `wrangler types` + `tsc --noEmit` across all workspaces
5. `pnpm run test` — agent compatibility, security/deploy/make/dev-vars boundaries, Worker & React Web tests with coverage gates, and E2E UC/AC traceability

## Failure Triage Workflow

1. **Isolate the failing gate** instead of re-running the entire suite blindly:
   - Lint/format: `pnpm run fix` then `pnpm run lint`
   - Dependency audit: `pnpm run deps:check` (remove unused deps or declare direct imports; never add broad `ignoreDependencies` in `knip.jsonc`)
   - Terraform: `pnpm run infra:check`
   - Typegeneration & types: `pnpm -r cf-typegen && pnpm run typecheck`
   - Single Worker test: `pnpm --filter <pkg> exec vitest run -t "<pattern>"`
   - Single Web test: `pnpm --filter <pkg> exec vitest run --config vitest.web.config.ts -t "<pattern>"`
   - Traceability: `pnpm run test:traceability`
2. **Respect non-negotiable guardrails while fixing**:
   - Never lower coverage thresholds (Backend ≥ 80%, Frontend ≥ 60%) or exclude production files to make coverage pass.
   - Never replace strict Zod / Hono RPC types with `any` or unsafe casts.
   - If UI routes or flows changed, also run `pnpm --filter <pkg> e2e`.
3. **Re-run `pnpm check` end-to-end** once isolated fixes pass, and report what failed, why, and what changed.
