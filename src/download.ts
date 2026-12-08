export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export interface DownloadOptions {
	fetchImpl?: FetchLike;
	timeoutMs?: number;
	attempts?: number;
	maxBytes?: number;
	userAgent?: string;
}

export interface DownloadResult {
	bytes: Buffer;
	contentType: string;
	finalUrl: string;
	httpStatus: number;
}

export const USER_AGENT =
	'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';

export class PdfDownloadError extends Error {
	readonly status: number | undefined;

	constructor(message: string, status?: number) {
		super(message);
		this.name = 'PdfDownloadError';
		this.status = status;
	}
}

export class FileTooLargeError extends Error {
	readonly sizeBytes: number;

	constructor(sizeBytes: number) {
		super(`File is ${sizeBytes} bytes, above the configured limit`);
		this.name = 'FileTooLargeError';
		this.sizeBytes = sizeBytes;
	}
}

export class InvalidPdfError extends Error {
	constructor(url: string) {
		super(`Response from ${url} is not a PDF`);
		this.name = 'InvalidPdfError';
	}
}

async function sleep(milliseconds: number): Promise<void> {
	await new Promise<void>((resolve) => {
		setTimeout(resolve, milliseconds);
	});
}

export function looksLikePdf(bytes: Uint8Array): boolean {
	const head = Buffer.from(bytes.subarray(0, 1024)).toString('latin1');
	return head.includes('%PDF-');
}

function isRetryable(error: unknown): boolean {
	if (error instanceof FileTooLargeError || error instanceof InvalidPdfError) return false;
	if (error instanceof PdfDownloadError && error.status !== undefined) return error.status >= 500;
	return true;
}

function requestInit(options: DownloadOptions): RequestInit {
	return {
		redirect: 'follow',
		headers: {
			'user-agent': options.userAgent ?? USER_AGENT,
			accept: 'application/pdf,*/*;q=0.8',
			'accept-language': 'es-MX,es;q=0.9,en;q=0.8',
		},
		signal: AbortSignal.timeout(options.timeoutMs ?? 120_000),
	};
}

export async function fetchDeclaredSize(url: string, options: DownloadOptions = {}): Promise<number | null> {
	const fetchImpl = options.fetchImpl ?? fetch;
	try {
		const response = await fetchImpl(url, { ...requestInit(options), method: 'HEAD' });
		if (!response.ok) return null;
		const declared = Number(response.headers.get('content-length'));
		return Number.isFinite(declared) && declared > 0 ? declared : null;
	} catch {
		return null;
	}
}

export async function downloadPdf(url: string, options: DownloadOptions = {}): Promise<DownloadResult> {
	const fetchImpl = options.fetchImpl ?? fetch;
	const attempts = Math.max(1, options.attempts ?? 3);
	const maxBytes = options.maxBytes ?? Number.POSITIVE_INFINITY;
	let lastError: unknown;

	for (let attempt = 1; attempt <= attempts; attempt++) {
		try {
			const response = await fetchImpl(url, requestInit(options));
			if (!response.ok) {
				throw new PdfDownloadError(`HTTP ${response.status} for ${url}`, response.status);
			}

			const declared = Number(response.headers.get('content-length'));
			if (Number.isFinite(declared) && declared > maxBytes) {
				throw new FileTooLargeError(declared);
			}

			const bytes = Buffer.from(await response.arrayBuffer());
			if (bytes.length > maxBytes) throw new FileTooLargeError(bytes.length);
			if (!looksLikePdf(bytes)) throw new InvalidPdfError(url);

			return {
				bytes,
				contentType: response.headers.get('content-type') ?? 'application/pdf',
				finalUrl: response.url || url,
				httpStatus: response.status,
			};
		} catch (error) {
			lastError = error;
			if (!isRetryable(error)) throw error;
		}

		if (attempt < attempts) await sleep(500 * 2 ** (attempt - 1));
	}

	throw lastError instanceof Error ? lastError : new PdfDownloadError(String(lastError));
}
