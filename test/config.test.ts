import { describe, expect, it } from 'vitest';

import { resolveConfig } from '../src/config.js';

describe('resolveConfig', () => {
	it('returns production defaults for an empty input', () => {
		const config = resolveConfig();

		expect(config.baseUrl).toBe('https://www.terramarbrands.com.mx');
		expect(config.apiBaseUrl).toBe('https://terramarbrands.mx/wsTerramarV2/Service1.svc');
		expect(config.startUrls).toEqual(['https://www.terramarbrands.com.mx/']);
		expect(config.documentHosts).toEqual(['terramarbrands.com.mx', 'terramarbrands.mx']);
		expect(config.ignoreUrlPatterns).toEqual(['/webpage/productos/**']);
		expect(config.crawlProductPages).toBe(false);
		expect(config.storePdfFiles).toBe(true);
		expect(config.maxRequestsPerCrawl).toBe(500);
		expect(config.maxConcurrency).toBe(2);
		expect(config.maxBytes).toBe(200 * 1024 * 1024);
	});

	it('trims trailing slashes and normalizes start URLs', () => {
		const config = resolveConfig({
			baseUrl: 'https://www.terramarbrands.com.mx///',
			apiBaseUrl: 'https://terramarbrands.mx/wsTerramarV2/Service1.svc/',
			startUrls: [
				'https://www.terramarbrands.com.mx/catalog',
				{ url: ' https://www.terramarbrands.com.mx/career ' },
			],
		});

		expect(config.baseUrl).toBe('https://www.terramarbrands.com.mx');
		expect(config.apiBaseUrl).toBe('https://terramarbrands.mx/wsTerramarV2/Service1.svc');
		expect(config.startUrls).toEqual([
			'https://www.terramarbrands.com.mx/catalog',
			'https://www.terramarbrands.com.mx/career',
		]);
	});

	it('accepts string start URLs and falls back to the base URL when omitted', () => {
		expect(resolveConfig({ startUrls: ['https://example.com/a'] }).startUrls).toEqual(['https://example.com/a']);
		expect(resolveConfig({}).startUrls).toEqual(['https://www.terramarbrands.com.mx/']);
	});

	it('keeps an explicitly empty start URL list', () => {
		expect(resolveConfig({ startUrls: [] }).startUrls).toEqual([]);
	});

	it('treats a zero size limit as unlimited', () => {
		expect(resolveConfig({ maxFileSizeMb: 0 }).maxBytes).toBe(Number.POSITIVE_INFINITY);
	});

	it('clamps numeric values to their minimums', () => {
		const config = resolveConfig({ maxConcurrency: 0, maxRequestsPerCrawl: -5, requestTimeoutSecs: 1 });

		expect(config.maxConcurrency).toBe(1);
		expect(config.maxRequestsPerCrawl).toBe(1);
		expect(config.requestTimeoutMs).toBe(10_000);
	});

	it('deduplicates and trims SKUs', () => {
		const config = resolveConfig({ productSkus: [' A ', 'A', 'B', ''] });

		expect(config.productSkus).toEqual(['A', 'B']);
	});

	it('normalizes document hosts and drops empty entries', () => {
		const config = resolveConfig({ documentHosts: ['.TerramarBrands.com.mx', 'terramarbrands.mx', ''] });

		expect(config.documentHosts).toEqual(['terramarbrands.com.mx', 'terramarbrands.mx']);
	});

	it('trims and deduplicates ignore patterns', () => {
		const config = resolveConfig({
			ignoreUrlPatterns: [' /webpage/productos/** ', '/webpage/productos/**', '', '/docs/*.pdf'],
		});

		expect(config.ignoreUrlPatterns).toEqual(['/webpage/productos/**', '/docs/*.pdf']);
	});

	it('keeps an explicitly empty ignore list', () => {
		expect(resolveConfig({ ignoreUrlPatterns: [] }).ignoreUrlPatterns).toEqual([]);
	});
});
