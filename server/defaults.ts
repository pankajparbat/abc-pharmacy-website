import { db } from './db.ts';

/** Creates the two single-row records when they are missing, with neutral wording the owner then edits. */
export async function ensureBaseRows(siteUrl: string) {
  await db.pharmacyProfile.upsert({
    where: { id: 1 },
    update: {},
    create: {
      // Marked as demo until the owner replaces these.
      isDemo: true,
      name: 'Your pharmacy name',
      addressLine1: 'Your address',
      city: 'Your city',
      district: 'Your district',
      pincode: '226001',
      phone: '+91 00000 00000',
      email: 'contact@example.com',
      openingHours: Array.from({ length: 7 }, (_, day) => ({ day, closed: false, open: '09:00', close: '21:00' })),
    },
  });
  await db.websiteSettings.upsert({
    where: { id: 1 },
    update: {},
    create: {
      siteUrl,
      heroHeading: 'Check your medicine before you visit',
      heroText: 'Search the stock we publish every week, then call us or come to the counter.',
      privacyUpdatedOn: new Date(),
    },
  });
}
