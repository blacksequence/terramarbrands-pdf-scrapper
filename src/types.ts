export interface Input {
	startUrls?: (string | { url: string })[];
	baseUrl?: string;
	apiBaseUrl?: string;
	documentHosts?: string[];
	ignoreUrlPatterns?: string[];
	crawlProductPages?: boolean;
	productSkus?: string[];
	storePdfFiles?: boolean;
	maxFileSizeMb?: number;
	maxRequestsPerCrawl?: number;
	maxConcurrency?: number;
	requestTimeoutSecs?: number;
	proxyConfiguration?: ProxySettings;
}

export interface ProxySettings {
	useApifyProxy?: boolean;
	apifyProxyGroups?: string[];
	proxyUrls?: string[];
	[key: string]: unknown;
}

export interface ResolvedConfig {
	startUrls: string[];
	baseUrl: string;
	apiBaseUrl: string;
	documentHosts: string[];
	ignoreUrlPatterns: string[];
	crawlProductPages: boolean;
	productSkus: string[];
	storePdfFiles: boolean;
	maxFileSizeMb: number;
	maxBytes: number;
	maxRequestsPerCrawl: number;
	maxConcurrency: number;
	requestTimeoutMs: number;
	proxyConfiguration: ProxySettings;
}

export interface PdfLink {
	url: string;
	title: string;
}

export type SourceType = 'page' | 'product';

export interface PdfSource {
	sourcePage: string;
	sourceType: SourceType;
	sku?: string;
}

export type PdfStatus = 'stored' | 'not-stored' | 'skipped-too-large' | 'failed';

export interface StoredFile {
	mode: 'single' | 'chunked';
	keys: string[];
	publicUrls: string[];
}

export interface PdfItem {
	url: string;
	finalUrl?: string;
	fileName: string;
	title: string;
	sourcePage: string;
	sourceType: SourceType;
	sku?: string;
	contentType?: string;
	sizeBytes?: number;
	sha256?: string;
	httpStatus?: number;
	status: PdfStatus;
	storageMode: 'single' | 'chunked' | null;
	storageKeys: string[];
	storageUrl: string | null;
	error?: string;
	scrapedAt: string;
}
