---
last_modified: 2026-12-08
---

# PRD: Terramar Brands PDF Scraper

## tl;dr

Apify Actor that downloads every public PDF linked from [terramarbrands.com.mx](https://www.terramarbrands.com.mx/) and its subpages. The site is a create-react-app SPA with no sitemap, so the crawl renders pages with Playwright and follows internal links. Product technical data sheets are opt-in: product-page crawling is disabled by default, and `/webpage/productos/**` is ignored by default.

## Goals

- **Complete coverage**: every PDF linked from the site, including monthly banners, catalogue, forms, books and support material; per-SKU technical data sheets when product-page crawling is enabled
- **Configurable exclusions**: glob patterns skip whole URL paths, applied to both crawled pages and downloaded PDFs
- **Discoverable output**: one dataset item per PDF with source page, size, checksum and storage location
- **Files, not just links**: downloaded bytes in the key-value store, chunked when above the 9 MB record limit
- **Fresh by design**: no hardcoded PDF list, so monthly content changes are picked up on the next run
- **Cheap and safe**: image, font and media requests are blocked, concurrency is bounded, and a request cap protects the site

## Non-goals

- iPaper flipbooks on `/digitalcatalog` and `/digitalmagazine` are viewer publications, not downloadable PDFs
- Product data (names, prices, descriptions) — that is the sibling `terramarbrands-product-scrapper` Actor
- Files behind authentication, including `/admin` and the consultant cart

## User stories

- As a **brand team member**, I want a current archive of every PDF the site publishes so printed and digital material stays in sync
- As a **data engineer**, I want a stable JSON index with checksums so I can detect changed or new documents between runs
- As an **operator**, I want the Actor to run on a schedule and surface failures in its dataset instead of stopping silently

## Scope discovered on 2026-12-08

| Area                         | PDFs                              |
| ---------------------------- | --------------------------------- |
| Home, Consultoría, Servicios | 4 monthly banner PDFs             |
| Catálogo                     | 7 documents                       |
| Únete                        | 1 programme PDF                   |
| Materiales de apoyo          | 1 PDF                             |
| Mujeres Exitosas             | 2 book PDFs                       |
| Product pages (opt-in)       | 175 of 227 SKUs have a data sheet |

Total: 190 PDFs, 830,805,479 bytes (about 792 MiB). Counts change with site content.

## Success criteria

- A default run indexes every PDF that a manual browse of the non-product pages finds
- A run with an empty `startUrls` and product pages enabled indexes only the product data sheets
- Enabling `crawlProductPages` and clearing `ignoreUrlPatterns` adds the product data sheets
- The dataset reports `stored` for every PDF under the size limit
- Re-running produces the same URLs with fresh checksums and no duplicates
- A run completes well within the default Apify memory and time limits

## References

- [Implementation](./implementation.md)
- [Testing](./testing.md)
- [terramarbrands-product-scrapper](https://github.com/blacksequence/terramarbrands-product-scrapper)
