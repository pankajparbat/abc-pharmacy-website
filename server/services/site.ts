import type { OpeningHours } from '../../shared/schemas.ts';
import type { Site } from '../../shared/types.ts';
import { db, getProfile, getSettings } from '../db.ts';
import { countStock, disclosureTiming, publishedStock } from './stock.ts';

export const day = (d: Date | null) => d?.toISOString().slice(0, 10) ?? null;
export const fileUrl = (id: string | null) => (id ? `/api/public/files/${id}` : null);

/** What every public page needs. Also written into the first HTML response, so pages appear without a second request. */
export async function getSite(): Promise<Site> {
  const [p, s, stock] = await Promise.all([getProfile(), getSettings(), publishedStock()]);
  const shown = { where: { isDemo: true, isPublished: true } };
  const demo = async () =>
    p.isDemo || !!stock?.isDemo || (await Promise.all([db.pharmacyLicence.count(shown), db.pharmacist.count(shown), s.pricingEnabled ? db.hospitalPricing.count(shown) : 0])).some(Boolean);
  return {
    name: p.name,
    tagline: p.tagline,
    about: p.about,
    type: p.type,
    hospitalName: p.type === 'HOSPITAL' ? p.hospitalName : null,
    ownerName: p.ownerName,
    establishedYear: p.establishedYear,
    address: { line1: p.addressLine1, line2: p.addressLine2, city: p.city, district: p.district, state: p.state, pincode: p.pincode },
    phone: p.phone,
    whatsapp: p.whatsapp,
    email: p.email,
    mapUrl: p.mapUrl,
    openingHours: p.openingHours as OpeningHours,
    logoUrl: fileUrl(p.logoId),
    notice: !s.demoMode ? null : (await demo()) ? 'demo' : 'preview',
    isDemo: p.isDemo,
    heroHeading: s.heroHeading,
    heroText: s.heroText,
    announcement: s.announcement,
    pricingEnabled: s.pricingEnabled,
    showQuantities: s.showQuantities,
    privacy: { contactName: s.privacyContactName, contactEmail: s.privacyContactEmail || p.email, updatedOn: day(s.privacyUpdatedOn) },
    disclosure: {
      version: stock?.version ?? null,
      publishedAt: stock?.publishedAt.toISOString() ?? null,
      dueAt: disclosureTiming(stock?.publishedAt ?? null, s).dueAt,
      intervalDays: s.disclosureIntervalDays,
      counts: countStock(stock?.items ?? []),
    },
    updatedAt: p.updatedAt.toISOString(),
  };
}
