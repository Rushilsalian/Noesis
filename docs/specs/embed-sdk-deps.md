# Phase 3 (embed-sdk) — new dependencies

All versions are pinned exactly and were published at least 2 weeks before 2026-12-02. Added by workstream W0 (per `docs/specs/embed-sdk.md` §6 and §11). No other dependencies are added in W0. No Docker or other tooling is added.

| Package | Where | Version | Licence | Dev/runtime |
|---|---|---|---|---|
| `jose` | `web` (`apps/web`) | 6.2.17 (published 2026-11-09) | MIT | runtime, server only |
| `tsup` | `@noesis/embed` (`packages/embed-sdk`) | 9.0.0 (published 2026-10-14) | MIT | dev |

## `jose@6.2.17`

- **Why:** signs and verifies the HS256 embed JWT (`/api/v1/embed-tokens`, `/api/v1/embed/*`). `jwtVerify(token, key, { algorithms: ['HS256'], issuer, clockTolerance: 30 })` pins the algorithm explicitly, which closes `alg: none` and RS256/HS256 key-confusion attacks. It is the vetted JWT implementation on Web Crypto and works in the Node.js runtime.
- **Footprint:** zero runtime dependencies; used only in server route handlers and `apps/web/lib/server/embed-public`. It is never imported by client components or by `@noesis/embed` (the SDK only decodes `exp`, without verifying).
- **Alternatives considered:**
  - Hand-rolled HS256 on `node:crypto` (about 60 lines): no new dependency, but more review burden and a higher risk of subtle header/claim bugs.
  - `jsonwebtoken`: pulls in several transitive dependencies and has a history of algorithm-confusion advisories.
  - `@noble/hashes` plus manual encoding: same review burden as hand-rolled.

## `tsup@9.0.0`

- **Why:** builds `@noesis/embed` into ESM-only `dist/` bundles: `index.js` (web component with React bundled, `@noesis/charts` and `@noesis/shared` inlined), `react.js` (React and ECharts external), `*.d.ts`, and the IIFE `noesis-embed.global.js` for script-tag use. It is esbuild-based, so builds are fast and the config stays small.
- **Footprint:** dev dependency of `packages/embed-sdk` only; not shipped to users. Requires Node `^22.18 || ^24.11 || >=26`. Peer `typescript` is already in the repo. Its transitive `esbuild` and `rollup` binaries are dev-time only.
- **Alternatives considered:**
  - `vite` library mode: heavier toolchain and a second config surface for a package with two simple entries.
  - `esbuild` directly: needs a hand-written script for type declarations and the multi-entry setup.
  - `rollup` plus plugins: more configuration and more plugins to pin.
  - `tsc` alone: cannot bundle the web component or the IIFE.

## Other manifest changes (no new packages)

- The SDK package is renamed `@noesis/embed-sdk` to `@noesis/embed` (directory stays `packages/embed-sdk`). `transpilePackages` in `apps/web/next.config.ts` and `apps/atlas/next.config.ts` is updated to match.
- `pnpm-workspace.yaml` adds `examples/*` (for `examples/nextjs-host`, workstream 3.5).
- `turbo.json` `build` outputs gain `dist/**`.
