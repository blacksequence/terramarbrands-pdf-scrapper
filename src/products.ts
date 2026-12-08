import type { FetchLike } from './download.js';
import { PdfDownloadError, USER_AGENT } from './download.js';

interface RawProduct {
	clave?: unknown;
}

export interface FetchSkusOptions {
	fetchImpl?: FetchLike;
	timeoutMs?: number;
}

export function parseSkus(payload: unknown): string[] {
	if (!Array.isArray(payload)) return [];
	const skus = payload
		.map((row) => (row && typeof row === 'object' ? String((row as RawProduct).clave ?? '').trim() : ''))
		.filter((sku) => sku.length > 0);
	return [...new Set(skus)];
}

export async function fetchProductSkus(apiBaseUrl: string, options: FetchSkusOptions = {}): Promise<string[]> {
	const fetchImpl = options.fetchImpl ?? fetch;
	const url = `${apiBaseUrl.replace(/\/+$/, '')}/getDescripciones?depto=0`;
	const response = await fetchImpl(url, {
		headers: { 'user-agent': USER_AGENT, accept: 'application/json' },
		signal: AbortSignal.timeout(options.timeoutMs ?? 60_000),
	});

	if (!response.ok) {
		throw new PdfDownloadError(`HTTP ${response.status} while listing products`, response.status);
	}

	return parseSkus(await response.json());
}
