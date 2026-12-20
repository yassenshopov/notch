# Notch test suite

Vitest drives unit and hook tests for renderer `src/lib`, selected hooks, and pure Electron helpers.

```bash
npm test              # unit + dom + components (466+ tests)
npm run test:watch    # watch mode
npm run test:coverage # coverage report in coverage/ (CI gate on lint-build)
npm run test:e2e      # Playwright desktop + mobile + notch (CI e2e job)
npm run test:e2e:ui   # Playwright UI mode (local)
npm run test:all      # vitest then Playwright (local full suite)
```

## Layout

| Path | Scope |
|------|--------|
| `tests/unit/` | Pure TS helpers under `src/lib` |
| `tests/hooks/` | React hooks (`jsdom`) |
| `tests/dom/` | Small DOM interaction helpers (`jsdom`) |
| `tests/components/` | React component import + render smoke tests |
| `e2e/` | Playwright end-to-end (desktop + mobile shells) |
| `tests/electron/` | Main-process modules without UI |
| `tests/helpers/` | Shared test utilities (hash routes, etc.) |
| `tests/fixtures/` | Shared settings / weather / GitHub data |

Add tests next to the behavior they lock in — prefer fixtures over copying large domain types inline.

`tests/unit/lib-coverage.test.ts` fails if a new `src/lib/**` module has no test import and is not listed in `lib-coverage-allowlist.ts` (use the allowlist only for WebGL/IO-only code).