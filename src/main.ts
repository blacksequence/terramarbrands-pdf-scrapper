import { createHash } from 'node:crypto';

import type { PlaywrightCrawlingContext } from '@crawlee/playwright';
import { createPlaywrightRouter, PlaywrightCrawler } from '@crawlee/playwright';
import { Actor, log } from 'apify';

import { resolveConfig } from './config.js';
import { downloadPdf, fetchDeclaredSize, FileTooLargeError } from './download.js';
import { canonicalizeUrl, createIgnoreMatcher, extractPdfLinks } from './extract.js';
import { buildPdfItem, fileNameFromUrl } from './item.js';
import { fetchProductSkus } from './products.js';
import { buildPdfKey, storePdf } from './storage.js';
import type { Input, PdfItem, PdfLink, PdfSource, ResolvedConfig } from './types.js';

const ASSET_PATH = /\.(?:pdf|jpe?g|png|gif|svg|webp|ico|mp4|webm|mp3|zip|rar|7z|docx?|xlsx?|pptx?|woff2?|ttf)$/i;
const PAGE_RENDER_TIMEOUT_MS = 15_000;
const RENDER_SETTLE_MS = 600;

interface Stats {
	pagesCrawled: number;
	pagesFailed: number;
	pdfsDiscovered: number;
	filesStored: number;
	filesSkipped: number;
	failures: number;
	bytesStored: number;
}

function errorMessage(error: unknown): string {
	return error instanceof Error ? error.message : String(error);
}

async function sleep(milliseconds: number): Promise<void> {
	await new Promise<void>((resolve) => {
		setTimeout(resolve, milliseconds);
	});
}

export function createLimiter(maxConcurrent: number) {
	let active = 0;
	const waiters: (() => void)[] = [];

	const acquire = async (): Promise<void> => {
		await new Promise<void>((resolve) => {
			if (active < maxConcurrent) {
				active++;
				resolve();
				return;
			}
			waiters.push(() => {
				active++;
				resolve();
			});
		});
	};

	const release = (): void => {
		active--;
		waiters.shift()?.();
	};

	return async <T>(task: () => Promise<T>): Promise<T> => {
		await acquire();
		try {
			return await task();
		} finally {
			release();
		}
	};
}

function chooseProductSkus(config: ResolvedConfig, available: string[]): string[] {
	if (config.productSkus.length === 0) return available;
	const availableSet = new Set(available);
	return config.productSkus.filter((sku) => availableSet.size === 0 || availableSet.has(sku));
}

async function renderPage(page: PlaywrightCrawlingContext['page']): Promise<void> {
	await page
		.waitForFunction(() => (document.querySelector('#root')?.childElementCount ?? 0) > 0, undefined, {
			timeout: PAGE_RENDER_TIMEOUT_MS,
		})
		.catch(() => undefined);
	await sleep(RENDER_SETTLE_MS);
}

await Actor.init();

const input = (await Actor.getInput<Input>()) ?? {};
const config = resolveConfig(input);
const store = await Actor.openKeyValueStore();
const isIgnoredUrl = createIgnoreMatcher(config.ignoreUrlPatterns);

const stats: Stats = {
	pagesCrawled: 0,
	pagesFailed: 0,
	pdfsDiscovered: 0,
	filesStored: 0,
	filesSkipped: 0,
	failures: 0,
	bytesStored: 0,
};

const seenPdfUrls = new Set<string>();
const pending: Promise<void>[] = [];
const index: PdfItem[] = [];
const limit = createLimiter(config.maxConcurrency);

log.info('Starting Terramar Brands PDF scrape', {
	startUrls: config.startUrls,
	baseUrl: config.baseUrl,
	documentHosts: config.documentHosts,
	ignoreUrlPatterns: config.ignoreUrlPatterns,
	crawlProductPages: config.crawlProductPages,
	storePdfFiles: config.storePdfFiles,
	maxFileSizeMb: config.maxFileSizeMb,
});

async function processPdf(link: PdfLink, source: PdfSource): Promise<void> {
	const url = canonicalizeUrl(link.url, source.sourcePage);
	if (!url || seenPdfUrls.has(url)) return;

	seenPdfUrls.add(url);
	stats.pdfsDiscovered++;

	const scrapedAt = new Date().toISOString();
	const fileName = fileNameFromUrl(url);
	const title = link.title || fileName;
	const base = { url, fileName, title, source, scrapedAt };

	try {
		if (!config.storePdfFiles) {
			const item = buildPdfItem({ ...base, status: 'not-stored' });
			index.push(item);
			await Actor.pushData(item);
			return;
		}

		const declaredSize = await fetchDeclaredSize(url, { timeoutMs: config.requestTimeoutMs });
		if (declaredSize !== null && declaredSize > config.maxBytes) {
			stats.filesSkipped++;
			const item = buildPdfItem({
				...base,
				status: 'skipped-too-large',
				sizeBytes: declaredSize,
				error: `File is ${declaredSize} bytes, above the ${config.maxFileSizeMb} MB limit`,
			});
			index.push(item);
			await Actor.pushData(item);
			log.info(`Skipping oversized PDF ${url}`, { sizeBytes: declaredSize });
			return;
		}

		const download = await downloadPdf(url, {
			timeoutMs: config.requestTimeoutMs,
			maxBytes: config.maxBytes,
			attempts: 3,
		});
		const sha256 = createHash('sha256').update(download.bytes).digest('hex');
		const stored = await storePdf(store, buildPdfKey(fileName, sha256), download.bytes);

		stats.filesStored++;
		stats.bytesStored += download.bytes.length;

		const item = buildPdfItem({
			...base,
			finalUrl: download.finalUrl,
			contentType: download.contentType,
			sizeBytes: download.bytes.length,
			sha256,
			httpStatus: download.httpStatus,
			status: 'stored',
			stored,
		});
		index.push(item);
		await Actor.pushData(item);
		log.debug(`Stored PDF ${url}`, { sizeBytes: download.bytes.length, mode: stored.mode });
	} catch (error) {
		const isTooLarge = error instanceof FileTooLargeError;
		if (isTooLarge) stats.filesSkipped++;
		else stats.failures++;
		const item = buildPdfItem({
			...base,
			status: isTooLarge ? 'skipped-too-large' : 'failed',
			sizeBytes: isTooLarge ? error.sizeBytes : undefined,
			error: errorMessage(error),
		});
		index.push(item);
		await Actor.pushData(item);
		log.warning(`Failed to download PDF ${url}`, { error: errorMessage(error) });
	}
}

function pageHandler(sourceType: PdfSource['sourceType']) {
	return async (context: PlaywrightCrawlingContext): Promise<void> => {
		const { request, page } = context;
		const pageUrl = request.loadedUrl ?? request.url;
		stats.pagesCrawled++;

		await renderPage(page);
		const html = await page.content();
		const links = extractPdfLinks(html, pageUrl, {
			documentHosts: config.documentHosts,
			ignoreUrlPatterns: config.ignoreUrlPatterns,
		});
		const source: PdfSource = {
			sourcePage: pageUrl,
			sourceType,
			sku: typeof request.userData.sku === 'string' ? request.userData.sku : undefined,
		};

		for (const link of links) {
			pending.push(limit(async () => processPdf(link, source)));
		}

		if (sourceType === 'page') {
			const { hostname } = new URL(pageUrl);
			await context.enqueueLinks({
				strategy: 'same-hostname',
				exclude: ['**/digitalorder/**', '**/micatalogodigital/**'],
				transformRequestFunction: (candidate) => {
					try {
						const url = new URL(candidate.url);
						if (url.hostname !== hostname) return null;
						if (ASSET_PATH.test(url.pathname)) return null;
						if (url.pathname.startsWith('/products/product/')) return null;
						if (isIgnoredUrl(candidate.url)) return null;
						return candidate;
					} catch {
						return null;
					}
				},
			});
		}

		if (links.length > 0) {
			log.info(`Found ${links.length} PDF links on ${pageUrl}`);
		}
	};
}

let skus: string[] = [];
if (config.crawlProductPages) {
	try {
		const available = await fetchProductSkus(config.apiBaseUrl, { timeoutMs: config.requestTimeoutMs });
		skus = chooseProductSkus(config, available);
		if (config.productSkus.length > 0 && skus.length < config.productSkus.length) {
			const missing = config.productSkus.filter((sku) => !skus.includes(sku));
			log.warning('Some requested SKUs are not in the product API', { missing });
		}
	} catch (error) {
		log.warning('Could not list product SKUs; product data sheets will be skipped', {
			error: errorMessage(error),
		});
		skus = config.productSkus;
	}
	log.info(`Product pages to crawl: ${skus.length}`);
}

const router = createPlaywrightRouter();
router.addDefaultHandler(pageHandler('page'));
router.addHandler('PRODUCT', pageHandler('product'));

const proxyConfiguration = await Actor.createProxyConfiguration(config.proxyConfiguration);

const crawler = new PlaywrightCrawler({
	requestHandler: router,
	maxRequestsPerCrawl: config.maxRequestsPerCrawl,
	maxConcurrency: config.maxConcurrency,
	proxyConfiguration,
	navigationTimeoutSecs: Math.ceil(config.requestTimeoutMs / 1000),
	requestHandlerTimeoutSecs: Math.ceil(config.requestTimeoutMs / 1000) + 30,
	preNavigationHooks: [
		async ({ page }) => {
			await page.route('**/*', async (route) => {
				const type = route.request().resourceType();
				if (type === 'image' || type === 'font' || type === 'media') return route.abort();
				return route.continue();
			});
		},
	],
	launchContext: { launchOptions: { args: ['--disable-dev-shm-usage'] } },
	failedRequestHandler: ({ request }, error) => {
		stats.pagesFailed++;
		log.warning('Page failed', { url: request.url, error: errorMessage(error) });
	},
});

const requests = [
	...config.startUrls.map((url) => ({ url, userData: { label: 'PAGE' }, uniqueKey: `page:${url}` })),
	...skus
		.map((sku) => ({
			url: `${config.baseUrl}/products/product/${encodeURIComponent(sku)}`,
			userData: { label: 'PRODUCT', sku },
			uniqueKey: `product:${sku}`,
		}))
		.filter(({ url }) => !isIgnoredUrl(url)),
];

let crawlerError: unknown;
try {
	await crawler.run(requests);
} catch (error) {
	crawlerError = error;
	log.error('Crawler stopped with an error', { error: errorMessage(error) });
} finally {
	await Promise.allSettled(pending);

	const summary = {
		...stats,
		skusCrawled: skus.length,
		uniquePdfs: seenPdfUrls.size,
		startUrls: config.startUrls,
		finishedAt: new Date().toISOString(),
	};

	await store.setValue('pdf-index.json', index);
	await store.setValue('SUMMARY', summary);
	log.info('Scrape finished', summary);
}

if (crawlerError) {
	await Actor.fail('Crawler stopped with an error');
}

await Actor.exit();
