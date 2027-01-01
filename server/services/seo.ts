import type { Request } from 'express';
import { DAYS, type OpeningHours } from '../../shared/schemas.ts';
import { getProfile, getSettings } from '../db.ts';
import { getSite } from './site.ts';

const PAGES: Record<string, string> = {
  '/': '',
  '/about': 'About us',
  '/licence': 'Drug licence information',
  '/pharmacist': 'Registered pharmacist',
  '/medicines': 'Medicine stock',
  '/pricing': 'Medicine pricing',
  '/contact': 'Contact and opening hours',
  '/privacy': 'Privacy policy',
};

const inScript = (data: unknown) => JSON.stringify(data).replaceAll('<', '\\u003c');
const escape = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Fills the page title, description and business details before the app loads, for search and link previews. */
export async function renderIndex(template: string, req: Request): Promise<{ html: string; status: number }> {
  const [p, s, site] = await Promise.all([getProfile(), getSettings(), getSite()]);
  const path = req.path.replace(/\/+$/, '') || '/';
  const admin = path === '/admin' || path.startsWith('/admin/');
  const known = path in PAGES || admin;
  const page = PAGES[path];
  const mark = site.notice === 'demo' ? '[DEMO] ' : site.notice ? '[NOT LIVE] ' : '';
  const title = mark + (admin ? `Admin: ${p.name}` : page ? `${page}: ${p.name}` : `${p.name}, ${p.city}`);
  const description = mark + (s.metaDescription || p.tagline);
  const tags = [
    `<title>${escape(title)}</title>`,
    `<meta name="description" content="${escape(description)}">`,
    `<meta property="og:title" content="${escape(title)}">`,
    `<meta property="og:description" content="${escape(description)}">`,
    `<meta property="og:type" content="website">`,
  ];
  // The page reads this instead of asking for it again.
  if (!admin) tags.push(`<script type="application/json" id="site-data">${inScript(site)}</script>`);
  if (s.demoMode || admin || !known) tags.push('<meta name="robots" content="noindex">');
  else {
    tags.push(`<link rel="canonical" href="${escape(s.siteUrl + (path === '/' ? '' : path))}">`);
    if (path === '/') {
      const data = {
        '@context': 'https://schema.org',
        '@type': 'Pharmacy',
        name: p.name,
        url: s.siteUrl,
        telephone: p.phone,
        email: p.email,
        address: {
          '@type': 'PostalAddress',
          streetAddress: [p.addressLine1, p.addressLine2].filter(Boolean).join(', '),
          addressLocality: p.city,
          addressRegion: p.state,
          postalCode: p.pincode,
          addressCountry: 'IN',
        },
        openingHoursSpecification: (p.openingHours as OpeningHours)
          .filter((d) => !d.closed)
          .map((d) => ({ '@type': 'OpeningHoursSpecification', dayOfWeek: DAYS[d.day], opens: d.open, closes: d.close })),
      };
      tags.push(`<script type="application/ld+json">${inScript(data)}</script>`);
    }
  }
  return { html: template.replace(/<title>.*?<\/title>/s, () => tags.join('\n    ')), status: known ? 200 : 404 };
}

export async function robots() {
  const s = await getSettings();
  return s.demoMode ? 'User-agent: *\nDisallow: /\n' : `User-agent: *\nDisallow: /admin\nDisallow: /api\nSitemap: ${s.siteUrl}/sitemap.xml\n`;
}

export async function sitemap() {
  const s = await getSettings();
  const urls = Object.keys(PAGES).filter((p) => p !== '/pricing' || s.pricingEnabled);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls
    .map((p) => `<url><loc>${escape(s.siteUrl + (p === '/' ? '' : p))}</loc></url>`)
    .join('')}</urlset>\n`;
}
