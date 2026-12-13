import { describe, expect, it } from 'vitest';

import { createIgnoreMatcher, extractPdfLinks } from '../src/extract.js';

const HOSTS = ['terramarbrands.com.mx', 'terramarbrands.mx'];
const PAGE_URL = 'https://www.terramarbrands.com.mx/catalog';

function extract(html: string) {
	return extractPdfLinks(html, PAGE_URL, { documentHosts: HOSTS });
}

describe('extractPdfLinks', () => {
	it('collects absolute and relative PDF anchors with their labels', () => {
		const links = extract(`
            <a href="https://webimages.terramarbrands.com.mx/documents/CATALOGO_TERRAMAR.pdf">CATÁLOGO</a>
            <a href="/docs/solicitud.pdf">Solicitud de ingreso</a>
            <a href="/about">Acerca de</a>
        `);

		expect(links).toEqual([
			{
				url: 'https://webimages.terramarbrands.com.mx/documents/CATALOGO_TERRAMAR.pdf',
				title: 'CATÁLOGO',
			},
			{ url: 'https://www.terramarbrands.com.mx/docs/solicitud.pdf', title: 'Solicitud de ingreso' },
		]);
	});

	it('handles uppercase extensions and query strings', () => {
		const links = extract('<a href="https://terramarbrands.mx/descarga/TERRAMAR.PDF?version=2">Ver</a>');

		expect(links).toHaveLength(1);
		expect(links[0].url).toBe('https://terramarbrands.mx/descarga/TERRAMAR.PDF?version=2');
	});

	it('collects PDFs embedded in iframes, objects and links', () => {
		const links = extract(`
            <iframe src="https://webimages.terramarbrands.com.mx/preview.pdf"></iframe>
            <object data="https://docs.terramarbrands.com.mx/Libro.pdf"></object>
            <link rel="alternate" type="application/pdf" href="https://terramarbrands.mx/alt.pdf" />
        `);

		expect(links.map((link) => link.url)).toEqual([
			'https://webimages.terramarbrands.com.mx/preview.pdf',
			'https://docs.terramarbrands.com.mx/Libro.pdf',
			'https://terramarbrands.mx/alt.pdf',
		]);
	});

	it('collects PDF URLs found in serialized page data', () => {
		const links = extract(
			'<script>window.__DATA__ = {"archivo":"https://webimages.terramarbrands.com.mx/webpage/tarjetitas.pdf?x=1"}</script>',
		);

		expect(links).toEqual([
			{
				url: 'https://webimages.terramarbrands.com.mx/webpage/tarjetitas.pdf?x=1',
				title: '',
			},
		]);
	});

	it('rejects hosts that are not in the allowlist', () => {
		const links = extract(`
            <a href="https://example.com/other.pdf">Other</a>
            <a href="https://notterramarbrands.com.mx/trap.pdf">Trap</a>
        `);

		expect(links).toEqual([]);
	});

	it('deduplicates URLs and keeps the first non-empty label', () => {
		const links = extract(`
            <a href="https://terramarbrands.mx/a.pdf"></a>
            <a href="https://terramarbrands.mx/a.pdf">Ficha técnica</a>
            <a href="https://terramarbrands.mx/a.pdf#page=2">Otra</a>
        `);

		expect(links).toEqual([{ url: 'https://terramarbrands.mx/a.pdf', title: 'Ficha técnica' }]);
	});

	it('trims and collapses whitespace in labels', () => {
		const links = extract('<a href="https://terramarbrands.mx/a.pdf">  Ver   ficha\n técnica  </a>');

		expect(links[0].title).toBe('Ver ficha técnica');
	});

	it('ignores non-http links and non-pdf anchors', () => {
		const links = extract(`
            <a href="mailto:callcenter@terramarbrands.com">Correo</a>
            <a href="tel:3321014729">Teléfono</a>
            <a href="/products">Productos</a>
            <a href="https://terramarbrands.mx/document.pdf.jpg">Imagen</a>
        `);

		expect(links).toEqual([]);
	});

	it('drops PDF links that match an ignore pattern', () => {
		const links = extractPdfLinks(
			`
            <a href="https://webimages.terramarbrands.com.mx/webpage/productos/fichasTecnicas/19011.pdf">Ver ficha técnica</a>
            <a href="https://webimages.terramarbrands.com.mx/documents/CATALOGO_TERRAMAR.pdf">CATÁLOGO</a>
        `,
			PAGE_URL,
			{ documentHosts: HOSTS, ignoreUrlPatterns: ['/webpage/productos/**'] },
		);

		expect(links).toEqual([
			{
				url: 'https://webimages.terramarbrands.com.mx/documents/CATALOGO_TERRAMAR.pdf',
				title: 'CATÁLOGO',
			},
		]);
	});

	it('keeps every PDF when the ignore list is empty', () => {
		const links = extractPdfLinks(
			'<a href="https://webimages.terramarbrands.com.mx/webpage/productos/fichasTecnicas/19011.pdf">Ficha</a>',
			PAGE_URL,
			{ documentHosts: HOSTS, ignoreUrlPatterns: [] },
		);

		expect(links).toHaveLength(1);
	});
});

describe('createIgnoreMatcher', () => {
	it('matches patterns against the full URL and the path', () => {
		const ignored = createIgnoreMatcher(['/webpage/productos/**', '**/old/*.pdf']);

		expect(ignored('https://webimages.terramarbrands.com.mx/webpage/productos/fichasTecnicas/19011.pdf')).toBe(
			true,
		);
		expect(ignored('https://terramarbrands.mx/assets/old/guide.pdf')).toBe(true);
		expect(ignored('https://terramarbrands.mx/documents/CATALOGO.pdf')).toBe(false);
	});

	it('treats a missing or empty pattern list as a no-op', () => {
		expect(createIgnoreMatcher()('https://terramarbrands.mx/a.pdf')).toBe(false);
		expect(createIgnoreMatcher([])('https://terramarbrands.mx/a.pdf')).toBe(false);
	});
});
