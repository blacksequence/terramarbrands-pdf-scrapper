import { describe, expect, it } from 'vitest';

import { fetchProductSkus, parseSkus } from '../src/products.js';

describe('parseSkus', () => {
	it('extracts unique, trimmed SKUs and ignores malformed rows', () => {
		const skus = parseSkus([
			{ clave: 'A' },
			{ clave: ' A ' },
			{ clave: 'B' },
			{ clave: '' },
			{ clave: null },
			null,
			'C',
		]);

		expect(skus).toEqual(['A', 'B']);
	});

	it('returns an empty list for non-array payloads', () => {
		expect(parseSkus({ clave: 'A' })).toEqual([]);
		expect(parseSkus(null)).toEqual([]);
	});
});

describe('fetchProductSkus', () => {
	it('calls the catalog endpoint and returns SKUs', async () => {
		let requested = '';
		const skus = await fetchProductSkus('https://terramarbrands.mx/wsTerramarV2/Service1.svc/', {
			fetchImpl: async (url) => {
				requested = url;
				return new Response(JSON.stringify([{ clave: 'A' }, { clave: 'B' }]), {
					status: 200,
					headers: { 'content-type': 'application/json' },
				});
			},
		});

		expect(requested).toBe('https://terramarbrands.mx/wsTerramarV2/Service1.svc/getDescripciones?depto=0');
		expect(skus).toEqual(['A', 'B']);
	});

	it('throws on a failed product listing', async () => {
		const promise = fetchProductSkus('https://terramarbrands.mx/wsTerramarV2/Service1.svc', {
			fetchImpl: async () => new Response('down', { status: 502 }),
		});

		await expect(promise).rejects.toThrow('HTTP 502');
	});
});
