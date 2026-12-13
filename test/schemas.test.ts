import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { resolveConfig } from '../src/config.js';
import { buildPdfItem } from '../src/item.js';
import type { PdfStatus } from '../src/types.js';

function readSchema(name: string): any {
	return JSON.parse(readFileSync(new URL(`../.actor/${name}`, import.meta.url), 'utf-8'));
}

describe('input schema', () => {
	const schema = readSchema('input_schema.json');
	const config = resolveConfig({});

	it('declares no required fields without a default', () => {
		for (const field of schema.required ?? []) {
			expect(schema.properties[field]?.default ?? schema.properties[field]?.prefill).toBeDefined();
		}
	});

	it('matches the runtime defaults', () => {
		expect(schema.properties.baseUrl.default).toBe(config.baseUrl);
		expect(schema.properties.apiBaseUrl.default).toBe(config.apiBaseUrl);
		expect(schema.properties.documentHosts.default).toEqual(config.documentHosts);
		expect(schema.properties.ignoreUrlPatterns.default).toEqual(config.ignoreUrlPatterns);
		expect(schema.properties.crawlProductPages.default).toBe(config.crawlProductPages);
		expect(schema.properties.storePdfFiles.default).toBe(config.storePdfFiles);
		expect(schema.properties.maxFileSizeMb.default).toBe(config.maxFileSizeMb);
		expect(schema.properties.maxRequestsPerCrawl.default).toBe(config.maxRequestsPerCrawl);
		expect(schema.properties.maxConcurrency.default).toBe(config.maxConcurrency);
		expect(schema.properties.requestTimeoutSecs.default).toBe(config.requestTimeoutMs / 1000);
		expect(schema.properties.startUrls.default).toEqual([{ url: config.startUrls[0] }]);
	});

	it('declares defaults of the matching type', () => {
		for (const [field, property] of Object.entries<any>(schema.properties)) {
			if (property.default === undefined) continue;
			if (property.type === 'array') {
				expect(Array.isArray(property.default), field).toBe(true);
				continue;
			}
			const expected = property.type === 'integer' ? 'number' : property.type;
			expect(typeof property.default, field).toBe(expected);
		}
	});
});

describe('dataset schema', () => {
	const schema = readSchema('dataset_schema.json');
	const statuses: PdfStatus[] = ['stored', 'not-stored', 'skipped-too-large', 'failed'];

	function sampleItem(status: PdfStatus) {
		return buildPdfItem({
			url: 'https://terramarbrands.mx/a.pdf',
			finalUrl: 'https://terramarbrands.mx/a.pdf',
			fileName: 'a.pdf',
			title: 'a.pdf',
			source: { sourcePage: 'https://www.terramarbrands.com.mx/catalog', sourceType: 'page', sku: 'A' },
			contentType: 'application/pdf',
			sizeBytes: 10,
			sha256: 'abcdef0123456789',
			httpStatus: 200,
			status,
			stored: { mode: 'single', keys: ['pdf-a.pdf'], publicUrls: ['https://example.com/a.pdf'] },
			error: 'reason',
			scrapedAt: '2026-12-08T00:00:00.000Z',
		});
	}

	it('requires fields that every item carries', () => {
		for (const status of statuses) {
			const item = sampleItem(status);
			for (const field of schema.fields.required) {
				expect(item, `${status}:${field}`).toHaveProperty(field);
			}
		}
	});

	it('documents a status enum that matches the runtime statuses', () => {
		expect(schema.fields.properties.status.enum).toEqual(statuses);
	});

	it('documents only fields the actor can emit', () => {
		const item = sampleItem('stored');

		for (const field of Object.keys(schema.fields.properties)) {
			expect(item, field).toHaveProperty(field);
		}
	});
});
