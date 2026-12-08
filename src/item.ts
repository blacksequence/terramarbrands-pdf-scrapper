import type { PdfItem, PdfSource, PdfStatus, StoredFile } from './types.js';

export interface PdfItemInput {
	url: string;
	finalUrl?: string;
	fileName: string;
	title: string;
	source: PdfSource;
	contentType?: string;
	sizeBytes?: number;
	sha256?: string;
	httpStatus?: number;
	status: PdfStatus;
	stored?: StoredFile;
	error?: string;
	scrapedAt: string;
}

export function fileNameFromUrl(url: string): string {
	try {
		const segment = new URL(url).pathname.split('/').filter(Boolean).pop() ?? '';
		const decoded = decodeURIComponent(segment);
		const safe = decoded
			.replace(/[\\/:*?"<>|\p{Cc}]+/gu, '_')
			.trim()
			.slice(0, 150);
		if (!safe) return 'document.pdf';
		return /\.pdf$/i.test(safe) ? safe : `${safe}.pdf`;
	} catch {
		return 'document.pdf';
	}
}

export function buildPdfItem(input: PdfItemInput): PdfItem {
	const item: PdfItem = {
		url: input.url,
		fileName: input.fileName,
		title: input.title,
		sourcePage: input.source.sourcePage,
		sourceType: input.source.sourceType,
		status: input.status,
		storageMode: input.stored?.mode ?? null,
		storageKeys: input.stored?.keys ?? [],
		storageUrl: input.stored?.publicUrls[0] ?? null,
		scrapedAt: input.scrapedAt,
	};

	if (input.finalUrl) item.finalUrl = input.finalUrl;
	if (input.source.sku) item.sku = input.source.sku;
	if (input.contentType) item.contentType = input.contentType;
	if (input.sizeBytes !== undefined) item.sizeBytes = input.sizeBytes;
	if (input.sha256) item.sha256 = input.sha256;
	if (input.httpStatus !== undefined) item.httpStatus = input.httpStatus;
	if (input.error) item.error = input.error;

	return item;
}
