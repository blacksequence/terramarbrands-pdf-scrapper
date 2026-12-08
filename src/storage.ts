import type { StoredFile } from './types.js';

export const MAX_KV_RECORD_BYTES = 9 * 1024 * 1024;
export const PDF_CHUNK_BYTES = 8 * 1024 * 1024;

export interface PdfStore {
	setValue(key: string, value: Buffer, options?: { contentType?: string }): Promise<void>;
	getPublicUrl(key: string): string | Promise<string | undefined>;
}

export function buildPdfKey(fileName: string, sha256: string): string {
	const slug =
		fileName
			.replace(/\.pdf$/i, '')
			.normalize('NFKD')
			.replace(/[\u0300-\u036f]/g, '')
			.replace(/[^a-zA-Z0-9._-]+/g, '-')
			.replace(/^[-._]+|[-._]+$/g, '')
			.toLowerCase()
			.slice(0, 80) || 'document';
	return `pdf-${sha256.slice(0, 12)}-${slug}.pdf`;
}

async function publicUrl(store: PdfStore, key: string): Promise<string | undefined> {
	try {
		return await store.getPublicUrl(key);
	} catch {
		return undefined;
	}
}

export async function storePdf(store: PdfStore, baseKey: string, bytes: Buffer): Promise<StoredFile> {
	if (bytes.length <= MAX_KV_RECORD_BYTES) {
		await store.setValue(baseKey, bytes, { contentType: 'application/pdf' });
		const url = await publicUrl(store, baseKey);
		return { mode: 'single', keys: [baseKey], publicUrls: url ? [url] : [] };
	}

	const keys: string[] = [];
	for (let offset = 0, index = 0; offset < bytes.length; offset += PDF_CHUNK_BYTES, index++) {
		const key = `${baseKey}.part-${String(index).padStart(4, '0')}`;
		await store.setValue(key, bytes.subarray(offset, offset + PDF_CHUNK_BYTES), {
			contentType: 'application/octet-stream',
		});
		keys.push(key);
	}

	const urls = await Promise.all(keys.map(async (key) => publicUrl(store, key)));
	return { mode: 'chunked', keys, publicUrls: urls.filter((url): url is string => Boolean(url)) };
}

export function reassemblePdf(parts: Buffer[]): Buffer {
	return Buffer.concat(parts);
}
