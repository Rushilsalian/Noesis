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

- The SDK package is renamed `@noesis/embed-sdk` to `@noesis/embed` (directory stays `packages/embed-sdk`). `@noesis/embed` was later removed from `transpilePackages` in `apps/web/next.config.ts` and `apps/atlas/next.config.ts`, because neither app imports it (the example host builds it through its own workspace dependency).
- `pnpm-workspace.yaml` adds `examples/*` (for `examples/nextjs-host`, workstream 3.5).
- `turbo.json` `build` outputs gain `dist/**`.

## Dependencies added to the SDK and the example host (manifest audit)

All pinned exactly. Licences are those declared by each package.

### `@noesis/embed` (`packages/embed-sdk`)

| Package | Version | Licence | Kind | Why |
|---|---|---|---|---|
| `echarts` | 6.1.0 | Apache-2.0 | runtime dependency | Renders the charts. Imported only through `echarts/core` with the chart types and components in use, so unused parts are tree-shaken. It stays external in `react.js` (host installs it once) and is bundled in the web component entry. Same version as `@noesis/charts`. |
| `react`, `react-dom` | `^19.0.0` | MIT | optional peer dependencies | Needed only by the `@noesis/embed/react` entry. The web component entry bundles its own React, so script-tag and non-React hosts need neither. |
| `react`, `react-dom` | 19.2.9 | MIT | devDependency | Build and test the React entry and the web component. |
| `@types/react`, `@types/react-dom` | 19.2.18 / 19.2.7 | MIT | devDependency | Type declarations for the React entry (same versions as `apps/web`). |

Alternatives considered for `echarts`: `chart.js` and `uPlot` (would duplicate the chart set already used by the console and require a second theming layer). The SDK reuses `@noesis/charts`, which is ECharts based.

### `nextjs-host-example` (`examples/nextjs-host`, private, never published)

| Package | Version | Licence | Kind | Why |
|---|---|---|---|---|
| `@noesis/embed` | `workspace:*` | UNLICENSED (private, pending) | dependency | The SDK under demonstration. |
| `next` | 16.4.6 | MIT | dependency | Same version as `apps/web`; hosts the token route and pages. |
| `react`, `react-dom` | 19.2.9 | MIT | dependency | Same versions as `apps/web`. |
| `@types/node`, `@types/react`, `@types/react-dom` | 24.19.4 / 19.2.18 / 19.2.7 | MIT | devDependency | Type declarations (same as `apps/web`). |
| `typescript` | 5.9.3 | Apache-2.0 | devDependency | Type checking (same as the repo). |
| `vitest` | 4.1.12 | MIT | devDependency | Unit tests for the example's token helper (same as the repo). |

No dependency in the example is new to the repository: every version is already used elsewhere in the workspace.
