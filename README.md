# Terramar Brands PDF Scraper

Apify Actor that crawls [terramarbrands.com.mx](https://www.terramarbrands.com.mx/) and every page it links, then downloads all public PDFs: catalogues, promotional flyers, career programmes, books and support material. Product data sheets are opt-in: product-page crawling is disabled by default, and the `/webpage/productos/**` path is ignored by default.

The site is a React single-page app, so the crawler renders each page with Playwright before reading its links. Product pages are not reachable by link, so their SKUs come from the site's public product API when product-page crawling is enabled.

## What a run collects

| Source                       | Documents                                                                                  |
| ---------------------------- | ------------------------------------------------------------------------------------------ |
| Home, Consultoría, Servicios | Monthly banner PDFs                                                                        |
| Catálogo                     | Catalogue, promotions magazine, request forms, payment guides, car promotion, leader bonus |
| Únete / career               | Linaje programme                                                                           |
| Materiales de apoyo          | Support material                                                                           |
| Mujeres Exitosas             | Book editions I and II                                                                     |
| Every product page           | Technical data sheet (`fichasTecnicas/<SKU>.pdf`), opt-in and off by default               |

## Output

Each PDF becomes one dataset item:

```json
{
	"url": "https://webimages.terramarbrands.com.mx/webpage/productos/fichasTecnicas/A.pdf",
	"fileName": "A.pdf",
	"title": "Ver ficha técnica",
	"sourcePage": "https://www.terramarbrands.com.mx/products/product/A",
	"sourceType": "product",
	"sku": "A",
	"contentType": "application/pdf",
	"sizeBytes": 2177680,
	"sha256": "e3b0c44298fc1c149afbf4c8996fb924",
	"status": "stored",
	"storageMode": "single",
	"storageKeys": ["pdf-e3b0c44298fc-a.pdf"],
	"storageUrl": "https://api.apify.com/v2/key-value-stores/<store>/records/pdfs%2Fe3b0c44298fc-A.pdf",
	"scrapedAt": "2026-12-08T00:00:00.000Z"
}
```

The files themselves live in the run's key-value store under the `pdf-` key prefix. A full manifest is written to `pdf-index.json` and run counts to `SUMMARY`.

Files larger than the 9 MB platform record limit are split into `…part-0000`, `…part-0001` records. Concatenating the records listed in `storageKeys`, in order, rebuilds the PDF.

## Input

| Field                 | Type    | Default                                               | Description                                                                             |
| --------------------- | ------- | ----------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `startUrls`           | array   | `[{ "url": "https://www.terramarbrands.com.mx/" }]`   | Where the crawl starts; internal links are followed. An empty list crawls no site pages |
| `baseUrl`             | string  | `https://www.terramarbrands.com.mx`                   | Origin used to build product page URLs                                                  |
| `apiBaseUrl`          | string  | `https://terramarbrands.mx/wsTerramarV2/Service1.svc` | Product API used to list SKUs                                                           |
| `documentHosts`       | array   | `terramarbrands.com.mx`, `terramarbrands.mx`          | Only PDFs on these domains and their subdomains are downloaded                          |
| `ignoreUrlPatterns`   | array   | `/webpage/productos/**`                               | Glob patterns; matching pages are not crawled and matching PDFs are skipped             |
| `crawlProductPages`   | boolean | `false`                                               | Opt in to visiting every product page for its data sheet                                |
| `productSkus`         | array   | `[]`                                                  | Optional SKU allowlist; empty means every product                                       |
| `storePdfFiles`       | boolean | `true`                                                | Download PDFs; disable to collect URLs only                                             |
| `maxFileSizeMb`       | integer | `200`                                                 | Larger PDFs are listed but not downloaded; `0` removes the limit                        |
| `maxRequestsPerCrawl` | integer | `500`                                                 | Rendered-page limit; a full run uses about 250                                          |
| `maxConcurrency`      | integer | `2`                                                   | Browser pages rendered at once; raise it only with more than 2 GB of memory             |
| `requestTimeoutSecs`  | integer | `120`                                                 | Page-load and download timeout                                                          |
| `proxyConfiguration`  | object  | `{ "useApifyProxy": false }`                          | Not needed for this public site                                                         |

## Run locally

```bash
npm install
npx playwright install chromium
npm run start:dev
```

Results land in `storage/datasets/default` and `storage/key_value_stores/default`. Add an `INPUT.json` there to change the input. `storage/` is local-only and is never pushed to Apify.

## Deploy

```bash
npm run predeploy
npx apify-cli push
```

The GitHub Actions deploy workflow pushes on every change to `main` once an `APIFY_TOKEN` repository secret exists. See [GitHub Actions secrets](docs/github-actions-secrets.md) for the placeholder value and setup commands.

## Development

```bash
npm test          # unit tests
npm run lint      # eslint
npm run validate  # actor schema checks
npm run predeploy # validate + test + lint + build
```

## Notes

- Digital flipbooks on `/digitalcatalog` and `/digitalmagazine` are hosted by iPaper and are not PDF files, so they are out of scope.
- `ignoreUrlPatterns` accepts `*` (within a path segment) and `**` (across segments) and tests both the full URL and its path. Clear the list to download everything the crawl finds.
- Product data sheets are skipped twice by default: product pages are not crawled, and the `/webpage/productos/**` pattern filters any product PDF that another page links.
- For a product-sheets-only run, set `startUrls` to an empty list and enable `crawlProductPages`; the crawl is seeded from the product API alone.
- Monthly banners change on the site; the crawler discovers them on every run instead of using a fixed list.
- The site's product pages show a data sheet link only when the CDN file exists, so missing sheets are skipped automatically when product-page crawling is enabled.
