---
last_modified: 2026-12-08
---

# Implementation

## Why a browser

`https://www.terramarbrands.com.mx/` serves a 3 KB create-react-app shell. Every route renders client-side, `robots.txt` allows everything, and `sitemap.xml` returns 404. Extracting PDF links therefore requires executing the app, so the Actor uses `PlaywrightCrawler`.

The product catalogue page does not use anchors for product cards, so product pages cannot be reached by link following. Their SKUs come from the public WCF API used by the site itself.

## Flow

```text
1. Actor reads input, resolves defaults
2. When `crawlProductPages` is enabled, GET {apiBaseUrl}/getDescripciones?depto=0 -> 227 SKUs; the default run skips this step
3. PlaywrightCrawler starts with:
     - startUrls (default: https://www.terramarbrands.com.mx/; an empty list means no site pages)
     - one request per non-ignored SKU when product-page crawling is enabled
4. Each page is rendered, then scanned for PDF links; links matching `ignoreUrlPatterns` are dropped
5. Internal anchors are enqueued (same host, no assets, no product pages, no ignored paths)
6. Each unique PDF URL is probed, downloaded, hashed and stored
7. Dataset items + pdf-index.json + SUMMARY are written
```

## PDF discovery

`src/extract.ts` reads the rendered HTML with Cheerio and collects:

- `a[href]` whose pathname ends in `.pdf` (case-insensitive, query strings allowed)
- `iframe[src]`, `embed[src]`, `object[data]`, `link[href][type="application/pdf"]`
- absolute PDF URLs embedded in serialized JavaScript state, found by regular expression

Only hosts listed in `documentHosts` (and their subdomains) are accepted, which keeps unrelated external documents out. Anchors are resolved against the page URL and deduplicated after stripping the fragment; the first non-empty anchor text becomes the item title.

`ignoreUrlPatterns` is matched against both the full URL and its pathname, with `*` limited to one path segment and `**` spanning segments. The default `/webpage/productos/**` drops product data sheets even if a page links one directly.

## Verified sources

A full local run on 2026-12-08 crawled 246 pages and stored all 190 PDFs, 830,805,479 bytes, with matching checksums and no failures.

| Page                             | PDFs                                                                                                                                          |
| -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `/`, `/consultancy`, `/services` | `webimages.terramarbrands.com.mx/documents/diciembre/banner-diciembre-mexico-2026-0{3..6}.pdf`                                                |
| `/catalog`                       | `CATALOGO_TERRAMAR.pdf`, `magazine/revista_de_mes.pdf`, `SOLICITUDDECALIFICACION_N.pdf`, and four `terramarbrands.mx/descarga/codigoqr/*.pdf` |
| `/career`                        | `documents/career/PROGRAMA_LINAJE_TERRAMAR_2026.pdf`                                                                                          |
| `/materialesApoyo`               | `webpage/MaterialesApoyoMX/tarjetitas_navidenas.pdf`                                                                                          |
| `/mujeresExitosas`               | `docs.terramarbrands.com.mx/MujeresExitosas/Libro-Terramar-I-Edicion.pdf`, `...-II-Edicion.pdf`                                               |
| `/products/product/{sku}`        | `webimages.terramarbrands.com.mx/webpage/productos/fichasTecnicas/{sku}.pdf`                                                                  |

The product page renders its data sheet anchor only after the site's `ExisteRuta` check succeeds. In a 2026-12-08 probe, 175 of 227 SKUs had a data sheet; the CDN answers 403 for the rest and the page omits the link.

## Download and store

`src/download.ts`:

- `HEAD` first to read `Content-Length`, so oversized files are skipped without transferring them
- `GET` with redirect following, a browser user agent and a timeout
- retries network errors and 5xx up to three times with exponential backoff; 4xx is not retried
- validates the `%PDF-` header within the first kilobyte, so an error page served as `200` is rejected
- enforces `maxFileSizeMb` both from the declared length and the actual body

`src/storage.ts` writes each file under `pdf-<sha256-prefix>-<slug>.pdf` (key-value store keys cannot contain `/`). Apify rejects records above 9 MB (9,437,184 bytes), so larger files are written as 8 MB chunks named `.part-0000`, `.part-0001`, … The dataset item keeps the ordered `storageKeys`, and concatenating those records rebuilds the file.

`src/item.ts` builds the dataset item; failures are recorded as items with `status: "failed"` and an `error`, so one bad document never aborts the run.

## Crawl controls

- `maxRequestsPerCrawl` defaults to 500; a full run is roughly 18 site pages, plus 227 product pages when `crawlProductPages` is enabled
- `crawlProductPages` defaults to `false`, so a default run never requests `/products/product/*` or the product API
- `ignoreUrlPatterns` defaults to `/webpage/productos/**`; a matching page is not enqueued and a matching PDF is not recorded or downloaded
- `maxConcurrency` defaults to 2 and also caps simultaneous PDF transfers; each rendered page costs a few hundred MB, so raise it together with actor memory
- image, font and media requests are aborted, cutting bandwidth and render time
- product pages are seeded with `uniqueKey`, so redirects and duplicates do not re-render them
- internal link following skips assets and `/products/product/*`

## Outputs

| Location            | Content                                     |
| ------------------- | ------------------------------------------- |
| Dataset             | One item per PDF                            |
| KV `pdf-…`          | PDF bytes (single record or ordered chunks) |
| KV `pdf-index.json` | Full manifest                               |
| KV `SUMMARY`        | Page, PDF, storage and failure counts       |

## Container build

The Dockerfile copies `.npmrc` before each `npm install`. `.npmrc` sets `legacy-peer-deps=true` because `@apify/eslint-config@2.0.6` declares `eslint ^9` while the project uses eslint 10. Without that file the install fails with `ERESOLVE`; the production `--omit=dev` install fails too because peer resolution still reads devDependencies. Do not remove `.npmrc` from either `COPY` line.

## Failure modes

| Failure                 | Behaviour                                                   |
| ----------------------- | ----------------------------------------------------------- |
| Product API unreachable | Warning logged; product pages skipped, page crawl continues |
| Page render timeout     | Crawlee retries, then `failedRequestHandler` counts it      |
| PDF 403/404             | Item recorded with `status: "failed"` and the HTTP status   |
| PDF larger than limit   | Item recorded with `status: "skipped-too-large"`            |
| Missing data sheet      | Product page renders no link, so nothing is recorded        |
