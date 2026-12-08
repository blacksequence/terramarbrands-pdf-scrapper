import { describe, expect, it } from 'vitest';

import { MAX_KV_RECORD_BYTES, PDF_CHUNK_BYTES, buildPdfKey, reassemblePdf, storePdf } from '../src/storage.js';

function createFakeStore() {
	const records = new Map<string, Buffer>();
	return {
		records,
		async setValue(key: string, value: Buffer) {
			records.set(key, Buffer.from(value));
		},
		getPublicUrl(key: string) {
			return `https://api.apify.com/v2/key-value-stores/store/records/${encodeURIComponent(key)}`;
		},
	};
}

function patternBuffer(size: number): Buffer {
	const pattern = Buffer.from(Array.from({ length: 251 }, (_, index) => index));
	const buffer = Buffer.alloc(size);
	for (let offset = 0; offset < size; offset += pattern.length) {
		pattern.copy(buffer, offset);
	}
	return buffer;
}

describe('buildPdfKey', () => {
	it('builds a namespaced key from the checksum and a sanitized file name', () => {
		expect(buildPdfKey('Ficha Técnica Á.pdf', 'abcdef0123456789')).toBe('pdf-abcdef012345-ficha-tecnica-a.pdf');
	});

	it('falls back to a generic name for unusable input', () => {
		expect(buildPdfKey('...', 'abcdef0123456789')).toBe('pdf-abcdef012345-document.pdf');
	});
});

describe('storePdf', () => {
	it('stores small files as a single PDF record', async () => {
		const store = createFakeStore();
		const bytes = Buffer.from('%PDF-1.7 small');

		const result = await storePdf(store, 'pdf-small.pdf', bytes);

		expect(result.mode).toBe('single');
		expect(result.keys).toEqual(['pdf-small.pdf']);
		expect(result.publicUrls[0]).toContain('pdf-small.pdf');
		expect(store.records.get('pdf-small.pdf')?.equals(bytes)).toBe(true);
	});

	it('splits files above the record limit into ordered chunks that reassemble', async () => {
		const store = createFakeStore();
		const bytes = patternBuffer(MAX_KV_RECORD_BYTES + 1024);

		const result = await storePdf(store, 'pdf-large.pdf', bytes);

		expect(result.mode).toBe('chunked');
		expect(result.keys).toEqual(['pdf-large.pdf.part-0000', 'pdf-large.pdf.part-0001']);
		expect(store.records.get(result.keys[0])?.length).toBe(PDF_CHUNK_BYTES);
		expect(store.records.get(result.keys[1])?.length).toBe(MAX_KV_RECORD_BYTES + 1024 - PDF_CHUNK_BYTES);

		const parts = result.keys.map((key) => store.records.get(key) ?? Buffer.alloc(0));
		expect(reassemblePdf(parts).equals(bytes)).toBe(true);
	});

	it('keeps the chunk size below the platform record limit', () => {
		expect(PDF_CHUNK_BYTES).toBeLessThan(MAX_KV_RECORD_BYTES);
	});
});
