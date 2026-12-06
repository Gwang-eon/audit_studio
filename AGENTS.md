# Repository Guidelines

## Project Structure & Module Organization

Audit Studio is a local-first UI/UX audit and redline inspection tool for running web applications.

- `src/`: Node.js 22 HTTP server, routing (`src/routes/`), capture/audit engine, Playwright adapter, library scanner, and file-backed storage (`src/store.mjs`).
- `web/src/`: React 19 + Vite Studio UI, split into `api/`, `components/`, `features/` (`canvas/`, `screens/`, `inspector/`, `modals/`), and `styles/`.
- `extension/`: Unpacked Chrome/Edge extension for capturing the active tab (`manifest.json`, `popup.*`, generated `inspect.generated.js`, vendored `axe-core`).
- `skills/`: Built-in audit skill (`skills/ui-ux-redline-audit/SKILL.md`).
- `scripts/`: Build helper (`build-extension.mjs`) and Playwright E2E verification (`smoke.mjs`).
- `tests/`: Node test suite (`core.test.mjs`, `api.test.mjs`, `boundaries.test.mjs`) and local fixture app (`tests/fixture/`).
- `docs/`: Active architecture/roadmap docs (`ARCHITECTURE.md`, `ROADMAP.md`), `docs/reference/` (legacy prototypes), and `docs/archive/` (historical v4 specs).
- `.audit-studio/`: Runtime data directory (`workspace.json`, `runs/<id>.json`, `captures/<id>.png`). Git-ignored.

## Build, Test, and Development Commands

Requires Node.js >= 22.

```sh
npm install
npm run build        # Build React bundle (dist/) and extension scripts
npm start            # Start Studio on http://127.0.0.1:4318
npm run dev          # Start Studio with Vite middleware HMR
npm test             # Run unit, API, and security-boundary tests
npm run test:e2e     # Run Playwright E2E + accessibility + visual capture checks
```

Optional Playwright setup:

```sh
npm install playwright
npm run browser:install
```

## Coding Style & Naming Conventions

- ES Modules (`"type": "module"`) throughout backend (`.mjs`) and frontend (`.jsx`/`.js`).
- 2-space indentation in JS/JSX/CSS/HTML. Keep files focused and readable (no minified one-liners).
- Use `const` by default, `let` only when reassigning, `camelCase` for functions/variables, `PascalCase` for React components, `UPPER_SNAKE_CASE` for constants.
- Retain Korean UI copy and `lang="ko"`.
- Maintain strict local-only security boundaries: `127.0.0.1` binding, `Host`/`Origin` validation, `X-Audit-Token` for mutations and extension bridge, and server-side re-evaluation of capture data.

## Testing Guidelines

- Run `npm test` after every backend or storage change.
- Run `npm run build` and `npm run test:e2e` after frontend, layout, or capture changes.
- Studio desktop UI must pass `axe-core` WCAG 2.0/2.1/2.2 A/AA checks with 0 violations and keep the top chrome within 96px (`topbar` 52px + `workbar` 44px).
- Never treat unverified or stale items as `PASS`; preserve conservative verdict semantics (`FAIL` / `REVIEW` / `PASS` / `NOT_APPLICABLE`).
