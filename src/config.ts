import type { Input, ProxySettings, ResolvedConfig } from './types.js';

export const DEFAULTS = {
	baseUrl: 'https://www.terramarbrands.com.mx',
	apiBaseUrl: 'https://terramarbrands.mx/wsTerramarV2/Service1.svc',
	documentHosts: ['terramarbrands.com.mx', 'terramarbrands.mx'],
	ignoreUrlPatterns: ['/webpage/productos/**'],
	crawlProductPages: false,
	maxFileSizeMb: 200,
	maxRequestsPerCrawl: 500,
	maxConcurrency: 2,
	requestTimeoutSecs: 120,
	proxyConfiguration: { useApifyProxy: false } satisfies ProxySettings,
};

function trimSlashes(value: string): string {
	return value.trim().replace(/\/+$/, '');
}

function normalizeHosts(hosts: string[] | undefined): string[] {
	const source = hosts && hosts.length > 0 ? hosts : DEFAULTS.documentHosts;
	const normalized = source
		.map((host) => host.trim().toLowerCase().replace(/^\.+/, '').replace(/\/+$/, ''))
		.filter((host) => host.length > 0);
	return [...new Set(normalized)];
}

function normalizeStartUrls(input: Input, baseUrl: string): string[] {
	const raw = input.startUrls?.length ? input.startUrls : [{ url: `${baseUrl}/` }];
	const urls = raw
		.map((entry) => (typeof entry === 'string' ? entry.trim() : (entry.url?.trim() ?? '')))
		.filter(Boolean);
	return [...new Set(urls)];
}

function normalizePatterns(patterns: string[] | undefined, fallback: string[]): string[] {
	const source = patterns ?? fallback;
	return [...new Set(source.map((pattern) => String(pattern).trim()).filter((pattern) => pattern.length > 0))];
}

function normalizeSkus(skus: string[] | undefined): string[] {
	return [...new Set((skus ?? []).map((sku) => String(sku).trim()).filter(Boolean))];
}

function positiveInteger(value: number | undefined, fallback: number, minimum: number): number {
	if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
	return Math.max(minimum, Math.trunc(value));
}

export function resolveConfig(input: Input = {}): ResolvedConfig {
	const baseUrl = trimSlashes(input.baseUrl ?? DEFAULTS.baseUrl);
	const apiBaseUrl = trimSlashes(input.apiBaseUrl ?? DEFAULTS.apiBaseUrl);
	const maxFileSizeMb = positiveInteger(input.maxFileSizeMb ?? DEFAULTS.maxFileSizeMb, DEFAULTS.maxFileSizeMb, 0);

	return {
		startUrls: normalizeStartUrls(input, baseUrl),
		baseUrl,
		apiBaseUrl,
		documentHosts: normalizeHosts(input.documentHosts),
		ignoreUrlPatterns: normalizePatterns(input.ignoreUrlPatterns, DEFAULTS.ignoreUrlPatterns),
		crawlProductPages: input.crawlProductPages ?? DEFAULTS.crawlProductPages,
		productSkus: normalizeSkus(input.productSkus),
		storePdfFiles: input.storePdfFiles ?? true,
		maxFileSizeMb,
		maxBytes: maxFileSizeMb === 0 ? Number.POSITIVE_INFINITY : maxFileSizeMb * 1024 * 1024,
		maxRequestsPerCrawl: positiveInteger(input.maxRequestsPerCrawl, DEFAULTS.maxRequestsPerCrawl, 1),
		maxConcurrency: positiveInteger(input.maxConcurrency, DEFAULTS.maxConcurrency, 1),
		requestTimeoutMs: positiveInteger(input.requestTimeoutSecs, DEFAULTS.requestTimeoutSecs, 10) * 1000,
		proxyConfiguration: input.proxyConfiguration ?? DEFAULTS.proxyConfiguration,
	};
}
