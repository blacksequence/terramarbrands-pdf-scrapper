# AGENTS.md

Apify Actor that crawls `www.terramarbrands.com.mx` (React SPA) with Playwright and downloads every public PDF into the key-value store.

## Commands

- `npm test` - vitest unit tests, no network or browser
- `npm run lint` - eslint over `src/`
- `npm run validate` - actor schema and file checks
- `npm run build` - tsc to `dist/`
- `npm run predeploy` - validate, test, lint, build
- `npm run start:dev` - local run with tsx

## Layout

- `src/extract.ts` - PDF link discovery from rendered HTML
- `src/download.ts` - HTTP download, retries, PDF validation
- `src/storage.ts` - single/chunked key-value store writes
- `src/products.ts` - SKU list from the public WCF API
- `src/item.ts` - dataset item shape
- `src/main.ts` - crawler wiring and run summary

## Rules

- Keep `main.ts` wiring thin; put logic in the modules above so it stays testable without Apify.
- Apify key-value records cap at 9 MB. Never raise `PDF_CHUNK_BYTES` above that.
- Do not hardcode PDF URLs; discover them from rendered pages.
- Tests must not touch the live site; inject fetch and use a fake store.
- Keep `.actor/input_schema.json` defaults in sync with `src/config.ts`; `test/schemas.test.ts` enforces it.
