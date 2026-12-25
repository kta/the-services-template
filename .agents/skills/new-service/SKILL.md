---
name: new-service
description: Scaffold and wire a new SPA + Hono Worker + D1 domain service into the monorepo catalog, contracts, local dev scripts, and CI boundaries. Use when creating, scaffolding, or copying a new service, with or without a Tauri native shell.
---

# New Service

Follow `specs/README.md` and `AGENTS.md`. If no service name was supplied, ask for it first.

## Required template choice

Before copying anything, ask the user to choose exactly one template and wait for the answer:

- **Web only (recommended and default):** after this answer, copy `services/example_service`.
- **Web + Tauri:** after this answer, copy `services/example_tauri_service`.

Do not copy either template before the user answers. Do not infer Tauri from the product idea or silently keep/remove native assets after copying. If the answer is ambiguous, ask again. Confirm the implementation plan before large changes (AGENTS.md rule #10: no unapproved architecture or library decisions).

## Web only branch

1. Copy tracked source from `services/example_service` to `services/<service-name>`, excluding `dist`, `node_modules`, `.wrangler`, `worker-configuration.d.ts`, generated coverage/Playwright output, local `.dev.vars`, and `migrations/*`.
2. Rename the package to `@app/<service-name>`, D1 `database_name` to `<service_name>`, Wrangler Worker `name` to its hyphenated DNS-label form, storage keys, and dev/E2E ports. Keep same-origin browser transport and `sessionStorage`. Ensure no `src-tauri`, `@tauri-apps/*` dependencies, or `tauri` / `tauri:*` / `*:tauri` scripts exist.
3. Register the service in root `service-catalog.json` with `templateKind: "web"`, `native: false`, and reviewed `deployable` flag (worker-only services stay in `workerOnlyServices` as `{ directory, package, deployable }`). Run `node scripts/service-catalog.mjs validate`.
4. Verify:
   - `pnpm --filter @app/<service-name> test:all`
   - `pnpm --filter @app/<service-name> typecheck`
   - `pnpm --filter @app/<service-name> e2e`
   - `node scripts/check-tauri-boundary.mjs`

## Web + Tauri branch

1. Copy tracked source from `services/example_tauri_service` to `services/<service-name>`, excluding `dist`, `node_modules`, `.wrangler`, `worker-configuration.d.ts`, generated coverage/Playwright output, local `.dev.vars`, `migrations/*`, `src-tauri/gen`, and `src-tauri/target`.
2. Rename every Web and native identity: package, D1, hyphenated Worker name, dev/E2E ports, Tauri `productName` and `identifier`, Rust crate/library, fixed `TAURI_<SERVICE>_API_ORIGIN` build variable and release allowlist, navigation guard, native/browser storage keys, capability description, and Android/iOS/macOS overlays. Copy and rename `tauri-boundary.json`; explicitly review its `releaseOrigin` and every browser storage `path`, `tokenKey`, optional `organizationKey` / `logoutIntentKey`, and service-specific `reason`. Never leave template keys/reasons, invent an implicit empty allowlist, or broaden the release-origin allowlist. Keep Vite `strictPort: true` (`TAURI_DEV_HOST` is for development HMR only).
3. Register the service in root `service-catalog.json` with `templateKind: "tauri"`, `native: true`, reviewed `deployable` flag, and unique `nativeWorkflow`. Copy and rename `.github/workflows/example-tauri-build.yml` to that exact path. Run `node scripts/service-catalog.mjs validate` and `node --test scripts/check-deploy-boundary.test.mjs`.
4. Verify:
   - `pnpm --filter @app/<service-name> test:all`
   - `pnpm --filter @app/<service-name> typecheck`
   - `pnpm --filter @app/<service-name> e2e`
   - `cargo fmt --check --manifest-path services/<service-name>/src-tauri/Cargo.toml`
   - `cargo test --locked --manifest-path services/<service-name>/src-tauri/Cargo.toml`
   - `cargo clippy --all-targets --manifest-path services/<service-name>/src-tauri/Cargo.toml -- -D warnings`
   - `make build/<service-name>/tauri`
   - `node scripts/check-tauri-boundary.mjs`

## Common service wiring

1. **Specification**: Copy `specs/_service-template` to `specs/<service-name>` and complete `00_service-spec.md`.
2. **Contract**: Add and export `packages/contracts/src/<service-name>.ts` (Zod single source).
3. **Domain & Auth**: Replace example routes, Drizzle schema, and UI test-first (TDD). Production domains receive `JWT_PUBLIC_KEY` only (never `JWT_PRIVATE_KEY`); before setting `deployable: true`, implement `src/worker/production-auth.ts` + `test/production-auth.test.ts` (`AUTH_DEV_PRIVATE_KEY` / `AUTH_DEV_GRANT` stay local-only).
4. **Local dev**: Add to `DEV_ALL_SERVICES` in `Makefile`, keep `.dev.vars.example`, and verify `make dev-vars`, `make -n dev/<service-name>`, and `make -n dev/all`.
5. **DB & UI**: Generate/apply local D1 migrations, add Terraform D1 resource/output, and follow `docs/frontend/DESIGN_RULE.md` + `design-select` before writing UI JSX.
6. **Platform & CI wiring**: Wire root `package.json` `test` chain and `.github/workflows/ci.yml` manual `e2e` matrix. When `deployable: true`, follow the strict naming convention (`booking_service` → Worker `booking-service`, admin binding `BOOKING_SERVICE`, caller secret `ADMIN_TO_BOOKING_SERVICE_KEY`, `ADMIN_DOMAIN_IDENTITIES` entry, `cf-typegen`) and register across ops monitoring/backup and every ordered protected-main build, artifact, config, migration, deploy, remote-secret, and bootstrap surface (never add local production deploy or remote-migration scripts). When `deployable: false`, keep it out of all production surfaces.
7. **Final check**: Run `pnpm install`, `node scripts/service-catalog.mjs validate-repository`, and `pnpm check`.
