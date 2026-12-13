import * as cheerio from 'cheerio';

import type { PdfLink } from './types.js';

export interface ExtractOptions {
	documentHosts: string[];
	ignoreUrlPatterns?: string[];
}

const PDF_SUFFIX = /\.pdf$/i;
const EMBEDDED_PDF_URL = /https?:\/\/[^\s"'<>\\)]+?\.pdf(?![\w.-])(?:\?[^\s"'<>\\)]*)?/gi;
const MAX_TITLE_LENGTH = 200;
const REGEX_SPECIALS = /[.+^${}()|[\]\\]/g;

export function normalizeText(value: string): string {
	return value.replace(/\s+/g, ' ').trim();
}

function safeDecode(value: string): string {
	try {
		return decodeURIComponent(value);
	} catch {
		return value;
	}
}

export function canonicalizeUrl(rawUrl: string, baseUrl: string): string | null {
	try {
		const url = new URL(rawUrl.trim(), baseUrl);
		if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
		url.hash = '';
		return url.toString();
	} catch {
		return null;
	}
}

function globToRegExp(pattern: string): RegExp {
	const source = pattern
		.replace(REGEX_SPECIALS, '\\$&')
		.split('**')
		.map((part) => part.replace(/\*/g, '[^/]*').replace(/\?/g, '[^/]'))
		.join('.*');
	return new RegExp(`^${source}$`, 'i');
}

export function createIgnoreMatcher(patterns: string[] = []): (url: string) => boolean {
	const regexps = patterns.map(globToRegExp);
	if (regexps.length === 0) return () => false;

	return (url: string): boolean => {
		try {
			const { pathname } = new URL(url);
			return regexps.some((regexp) => regexp.test(url) || regexp.test(pathname));
		} catch {
			return false;
		}
	};
}

export function isPdfUrl(url: string): boolean {
	try {
		return PDF_SUFFIX.test(safeDecode(new URL(url).pathname));
	} catch {
		return false;
	}
}

export function isAllowedHost(url: string, documentHosts: string[]): boolean {
	try {
		const hostname = new URL(url).hostname.toLowerCase();
		return documentHosts.some((host) => {
			const allowed = host.toLowerCase().replace(/^\.+/, '');
			return hostname === allowed || hostname.endsWith(`.${allowed}`);
		});
	} catch {
		return false;
	}
}

export function extractPdfLinks(html: string, pageUrl: string, options: ExtractOptions): PdfLink[] {
	const $ = cheerio.load(html);
	const found = new Map<string, string>();
	const isIgnored = createIgnoreMatcher(options.ignoreUrlPatterns);

	const add = (rawUrl: string | undefined, title: string) => {
		if (!rawUrl) return;
		const canonical = canonicalizeUrl(rawUrl, pageUrl);
		if (
			!canonical ||
			!isPdfUrl(canonical) ||
			!isAllowedHost(canonical, options.documentHosts) ||
			isIgnored(canonical)
		) {
			return;
		}
		const cleanTitle = normalizeText(title).slice(0, MAX_TITLE_LENGTH);
		const existing = found.get(canonical);
		if (existing === undefined || (existing.length === 0 && cleanTitle.length > 0)) {
			found.set(canonical, cleanTitle);
		}
	};

	$('a[href]').each((_, element) => {
		const anchor = $(element);
		add(anchor.attr('href'), anchor.text() || anchor.attr('title') || anchor.attr('aria-label') || '');
	});

	$('iframe[src], embed[src], object[data], link[href][type="application/pdf"]').each((_, element) => {
		const node = $(element);
		add(
			node.attr('src') ?? node.attr('data') ?? node.attr('href'),
			node.attr('title') ?? node.attr('aria-label') ?? '',
		);
	});

	const decodedHtml = html.replace(/&amp;/g, '&');
	for (const match of decodedHtml.match(EMBEDDED_PDF_URL) ?? []) {
		add(match, '');
	}

	return [...found].map(([url, title]) => ({ url, title }));
}
