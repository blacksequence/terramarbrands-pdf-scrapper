import { describe, expect, it } from 'vitest';

import {
	FileTooLargeError,
	InvalidPdfError,
	PdfDownloadError,
	downloadPdf,
	fetchDeclaredSize,
	looksLikePdf,
} from '../src/download.js';

const PDF_BODY = Buffer.from('%PDF-1.7\n1 0 obj\n<<>>\nendobj\n%%EOF');
const URL = 'https://webimages.terramarbrands.com.mx/webpage/productos/fichasTecnicas/A.pdf';

function pdfResponse(body: Buffer = PDF_BODY, init: ResponseInit = {}) {
	return new Response(new Uint8Array(body), {
		status: 200,
		...init,
		headers: {
			'content-type': 'application/pdf',
			'content-length': String(body.length),
			...(init.headers ?? {}),
		},
	});
}

describe('downloadPdf', () => {
	it('returns bytes and metadata for a PDF response', async () => {
		const result = await downloadPdf(URL, { fetchImpl: async () => pdfResponse() });

		expect(result.bytes.equals(PDF_BODY)).toBe(true);
		expect(result.contentType).toBe('application/pdf');
		expect(result.httpStatus).toBe(200);
		expect(result.finalUrl).toBe(URL);
	});

	it('retries server errors and returns the later success', async () => {
		let calls = 0;
		const result = await downloadPdf(URL, {
			attempts: 3,
			fetchImpl: async () => {
				calls++;
				if (calls === 1) return new Response('boom', { status: 503 });
				return pdfResponse();
			},
		});

		expect(calls).toBe(2);
		expect(result.httpStatus).toBe(200);
	});

	it('does not retry client errors', async () => {
		let calls = 0;
		const promise = downloadPdf(URL, {
			attempts: 3,
			fetchImpl: async () => {
				calls++;
				return new Response('forbidden', { status: 403 });
			},
		});

		await expect(promise).rejects.toBeInstanceOf(PdfDownloadError);
		expect(calls).toBe(1);
	});

	it('rejects files above the byte limit without reading them', async () => {
		const promise = downloadPdf(URL, {
			maxBytes: 1024,
			fetchImpl: async () => pdfResponse(PDF_BODY, { headers: { 'content-length': '2048' } }),
		});

		await expect(promise).rejects.toBeInstanceOf(FileTooLargeError);
	});

	it('rejects a body that is not a PDF', async () => {
		const html = Buffer.from('<!doctype html><html><body>Not found</body></html>');
		const promise = downloadPdf(URL, {
			fetchImpl: async () => new Response(new Uint8Array(html), { status: 200 }),
		});

		await expect(promise).rejects.toBeInstanceOf(InvalidPdfError);
	});

	it('surfaces the last error when every attempt fails', async () => {
		let calls = 0;
		const promise = downloadPdf(URL, {
			attempts: 2,
			fetchImpl: async () => {
				calls++;
				throw new Error('socket hang up');
			},
		});

		await expect(promise).rejects.toThrow('socket hang up');
		expect(calls).toBe(2);
	});
});

describe('fetchDeclaredSize', () => {
	it('reads the content-length header', async () => {
		const size = await fetchDeclaredSize(URL, {
			fetchImpl: async () => new Response(null, { status: 200, headers: { 'content-length': '12345' } }),
		});

		expect(size).toBe(12345);
	});

	it('returns null when the server does not report a size', async () => {
		const size = await fetchDeclaredSize(URL, {
			fetchImpl: async () => new Response(null, { status: 200 }),
		});

		expect(size).toBeNull();
	});

	it('returns null when the probe fails', async () => {
		const size = await fetchDeclaredSize(URL, {
			fetchImpl: async () => {
				throw new Error('network down');
			},
		});

		expect(size).toBeNull();
	});
});

describe('looksLikePdf', () => {
	it('detects the PDF header inside the first kilobyte', () => {
		expect(looksLikePdf(Buffer.from('%PDF-1.4\n'))).toBe(true);
		expect(looksLikePdf(Buffer.concat([Buffer.alloc(100, 0x20), Buffer.from('%PDF-1.7')]))).toBe(true);
	});

	it('rejects HTML and empty buffers', () => {
		expect(looksLikePdf(Buffer.from('<html></html>'))).toBe(false);
		expect(looksLikePdf(Buffer.alloc(0))).toBe(false);
	});
});
