import { describe, expect, it } from 'vitest';

import { buildPdfItem, fileNameFromUrl } from '../src/item.js';

const SOURCE = {
	sourcePage: 'https://www.terramarbrands.com.mx/products/product/A',
	sourceType: 'product' as const,
	sku: 'A',
};
const SCRAPED_AT = '2026-12-08T00:00:00.000Z';

describe('fileNameFromUrl', () => {
	it('decodes the last path segment', () => {
		expect(fileNameFromUrl('https://terramarbrands.mx/descarga/SOLICITUD%20DE%20INGRESO.pdf')).toBe(
			'SOLICITUD DE INGRESO.pdf',
		);
	});

	it('adds a pdf extension when the URL has none', () => {
		expect(fileNameFromUrl('https://terramarbrands.mx/download?file=1')).toBe('download.pdf');
	});

	it('strips unsafe characters and falls back for empty paths', () => {
		expect(fileNameFromUrl('https://terramarbrands.mx/a/b:c*d.pdf')).toBe('b_c_d.pdf');
		expect(fileNameFromUrl('https://terramarbrands.mx/')).toBe('document.pdf');
	});
});

describe('buildPdfItem', () => {
	it('builds a stored item with file metadata and storage location', () => {
		const item = buildPdfItem({
			url: 'https://webimages.terramarbrands.com.mx/webpage/productos/fichasTecnicas/A.pdf',
			finalUrl: 'https://webimages.terramarbrands.com.mx/webpage/productos/fichasTecnicas/A.pdf',
			fileName: 'A.pdf',
			title: 'Ver ficha técnica',
			source: SOURCE,
			contentType: 'application/pdf',
			sizeBytes: 2177680,
			sha256: 'abcdef0123456789',
			httpStatus: 200,
			status: 'stored',
			stored: { mode: 'single', keys: ['pdf-abcdef012345-a.pdf'], publicUrls: ['https://example.com/A.pdf'] },
			scrapedAt: SCRAPED_AT,
		});

		expect(item).toMatchObject({
			url: 'https://webimages.terramarbrands.com.mx/webpage/productos/fichasTecnicas/A.pdf',
			fileName: 'A.pdf',
			title: 'Ver ficha técnica',
			sourcePage: SOURCE.sourcePage,
			sourceType: 'product',
			sku: 'A',
			sizeBytes: 2177680,
			status: 'stored',
			storageMode: 'single',
			storageKeys: ['pdf-abcdef012345-a.pdf'],
			storageUrl: 'https://example.com/A.pdf',
			scrapedAt: SCRAPED_AT,
		});
	});

	it('builds a metadata-only item without storage fields', () => {
		const item = buildPdfItem({
			url: 'https://terramarbrands.mx/a.pdf',
			fileName: 'a.pdf',
			title: 'a.pdf',
			source: { sourcePage: 'https://www.terramarbrands.com.mx/catalog', sourceType: 'page' },
			status: 'not-stored',
			scrapedAt: SCRAPED_AT,
		});

		expect(item.storageMode).toBeNull();
		expect(item.storageKeys).toEqual([]);
		expect(item.storageUrl).toBeNull();
		expect(item.sku).toBeUndefined();
	});

	it('records the failure reason', () => {
		const item = buildPdfItem({
			url: 'https://terramarbrands.mx/a.pdf',
			fileName: 'a.pdf',
			title: 'a.pdf',
			source: { sourcePage: 'https://www.terramarbrands.com.mx/catalog', sourceType: 'page' },
			status: 'failed',
			error: 'HTTP 403',
			scrapedAt: SCRAPED_AT,
		});

		expect(item.status).toBe('failed');
		expect(item.error).toBe('HTTP 403');
	});
});
