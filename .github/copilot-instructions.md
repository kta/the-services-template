# Copilot Instructions

Canonical agent instructions live in [`AGENTS.md`](../AGENTS.md) — read it first, along with `services/<name>/AGENTS.md` when working inside a service.

## Core Invariants

- **Architecture**: Cloudflare free-tier TypeScript monorepo. Each SPA service is **one Worker** serving React SPA + Hono API on the same origin (no CORS) with its own D1 database. Service metadata is governed by [`service-catalog.json`](../service-catalog.json).
- **Service templates**: Use `.agents/skills/new-service/SKILL.md` and ask the user to choose **Web only** (`services/example_service`, recommended) or **Web + Tauri** (`services/example_tauri_service`) before copying.
- **Definition of done**: `pnpm check` (`lint` + `deps:check` + `infra:check` + `typecheck` + `test` with coverage & E2E traceability) must be green.
- **Single source of types**: Zod schemas in `packages/contracts` + chained Hono RPC (`AppType`). Never hand-write API DTOs or use `any`.
- **Design tokens only**: Use semantic tokens from `packages/ui/src/theme.css`. Never use Tailwind default color palettes or arbitrary values (`p-[13px]`, `text-[#hex]`). Follow `docs/frontend/DESIGN_RULE.md` for UI changes.
- **Tenant & domain isolation**: Scope every domain query by `organization_id` from the verified JWT `org` claim. Never join across D1 databases; sync via service bindings with caller-specific `x-internal-key` / `x-internal-caller`.
- **Workflow & security**: SDD (`docs/spec-workflow/SPEC_WORKFLOW.md`) for behavior changes, TDD (Red → Green → Refactor) for backend and frontend, Conventional Commits, and zero secrets in code/vars (production deploys and secrets run exclusively via protected `main` GitHub Actions workflows). Never hardcode tool versions in README or docs.
