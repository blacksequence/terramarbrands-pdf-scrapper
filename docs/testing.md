---
last_modified: 2026-12-08
---

# Testing

## Unit tests

```bash
npm test
```

| File                    | Covers                                                                                                           |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `test/extract.test.ts`  | Anchor, iframe, object, link and embedded-JSON discovery; host allowlist; ignore patterns; dedupe; label cleanup |
| `test/download.test.ts` | PDF header validation, retries on 5xx, no retry on 4xx, size limit, declared-size probe                          |
| `test/storage.test.ts`  | Key naming, single-record storage, chunking above 9 MB, byte-exact reassembly                                    |
| `test/config.test.ts`   | Defaults, URL normalization, SKU and pattern normalization, minimums, unlimited size                             |
| `test/products.test.ts` | Product API parsing and failure handling                                                                         |
| `test/item.test.ts`     | File-name derivation and dataset item shape per status                                                           |
| `test/schemas.test.ts`  | Input schema defaults match runtime, dataset schema matches emitted items                                        |

No test uses the network or a browser; fetch is injected and the key-value store is a fake.

## Actor schema checks

```bash
npm run validate
```

Verifies `.actor/actor.json` references resolve, the input schema parses, required fields have defaults, default types match, and the Dockerfile, dataset schema, output schema, entry point and lockfile exist.

## Local end-to-end

```bash
npm install
npx playwright install chromium
npm run start:dev
```

Check:

- exit code 0
- `storage/datasets/default/` holds one JSON file per PDF
- items have `status: "stored"` for existing PDFs
- `storage/key_value_stores/default/` holds the `pdf-…` files
- `SUMMARY` counts match the dataset

A quick smoke run with a small input:

```bash
mkdir -p storage/key_value_stores/default
cat > storage/key_value_stores/default/INPUT.json <<'JSON'
{
    "startUrls": [{ "url": "https://www.terramarbrands.com.mx/catalog" }],
    "crawlProductPages": false,
    "maxRequestsPerCrawl": 2,
    "maxFileSizeMb": 10
}
JSON
npm run start:dev
```

Expected: the catalogue PDFs appear and files above 10 MB are `skipped-too-large`. The crawler may still follow the site nav, so `maxRequestsPerCrawl` bounds the run.

## Cloud verification

```bash
npm run predeploy
npx apify-cli push
```

Then run with default input on Apify and confirm:

- run succeeds and memory stays under 4 GB
- dataset has about 190 items
- `SUMMARY` shows `filesStored` equal to `stored` items
- a chunked file (catalogue or magazine) reassembles from its `storageKeys`

## Failure injection

- Point `documentHosts` at a foreign domain: nothing is downloaded and no items are written
- Set `storePdfFiles: false`: dataset lists URLs with `status: "not-stored"`
- Set `maxFileSizeMb: 1`: every real PDF is `skipped-too-large`
- Set `apiBaseUrl` to an unreachable host: a warning is logged and the page crawl still completes
- Leave `crawlProductPages` at its default `false`: `SUMMARY.skusCrawled` is 0 and no product page is requested
- Set `ignoreUrlPatterns` to `["/webpage/productos/**"]`, enable product pages and request one SKU: the product page is crawled but its data sheet is not recorded; clear the list and the same run records it
