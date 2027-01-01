// Demo data and going live. Made-up records carry isDemo, only the seed sets it, and the website
// cannot go live while any are left.
import type { Request } from 'express';
import type { Launch, LaunchCheck } from '../../shared/types.ts';
import { db, getProfile, getSettings } from '../db.ts';
import { HttpError } from '../http.ts';
import { audit } from './audit.ts';
import { latestDisclosure, disclosureTiming } from './stock.ts';
import { storage } from './storage.ts';

const LEFTOVER = /\b(demo|sample)\b|your (pharmacy name|address|city|district)|@example\.|00000 ?00000/i;
const isLeftover = (v: unknown) => LEFTOVER.test(typeof v === 'string' ? v : v && typeof v === 'object' ? JSON.stringify(v) : '');

/** A demo record stays demo until the owner clears the mark, and only if no demo wording is left in it. */
const FILES = ['logoId', 'photoId', 'documentId', 'registrationDocId'];
export async function resolveDemo(before: { isDemo: boolean } | null, input: { isDemo: boolean } & Record<string, unknown>) {
  if (!before?.isDemo) return false;
  if (input.isDemo) return true;
  const demoFiles = await db.uploadedDocument.findMany({ where: { isDemo: true, id: { in: FILES.map((k) => input[k]).filter((v) => typeof v === 'string') } }, select: { id: true } });
  const left = Object.entries(input).filter(([k, v]) => (FILES.includes(k) ? demoFiles.some((f) => f.id === v) : isLeftover(v)));
  if (left.length)
    throw new HttpError(422, 'Some demo details are still here. Replace them first.', Object.fromEntries(left.map(([k]) => [k, FILES.includes(k) ? 'This is still the demo file. Upload the real one, or remove it.' : 'This is still demo text. Enter the real detail.'])));
  return false;
}

const day = (d: Date | null) => d?.toISOString().slice(0, 10) ?? null;
const isLocal = (url: string) => /\/\/(localhost|127\.0\.0\.1)/.test(url);

export async function getLaunch(): Promise<Launch> {
  const isDemo = { where: { isDemo: true } };
  const [profile, s, licence, pharmacists, demoPharmacists, medicines, prices, stock] = await Promise.all([
    getProfile(),
    getSettings(),
    db.pharmacyLicence.findUnique({ where: { id: 1 } }),
    db.pharmacist.count({ where: { isPublished: true, isDemo: false, photoId: { not: null } } }),
    db.pharmacist.count(isDemo),
    db.medicine.count(isDemo),
    db.hospitalPricing.count(isDemo),
    latestDisclosure(),
  ]);
  const required = (id: string, done: boolean, label: string, help: string, to: string): LaunchCheck => ({ id, done, required: true, label, help, to });
  const checks: LaunchCheck[] = [
    required('profile', !profile.isDemo, 'Enter your real pharmacy details', 'Name, owner, address, phone, email and opening hours.', '/admin/profile'),
    required('licence', !!licence?.isPublished && !licence.isDemo, 'Enter your real drug licence', 'Licence numbers, holder and premises address, exactly as printed.', '/admin/licence'),
    required('pharmacist', pharmacists > 0 && !demoPharmacists, 'Add your real pharmacist, with a photograph', `Name, registration number, photograph and consent.${demoPharmacists ? ' Delete the demo pharmacist.' : ''}`, '/admin/pharmacists'),
    required('stock', !!stock && !stock.isDemo && !medicines && disclosureTiming(stock.publishedAt, s).state !== 'overdue', 'Publish your real stock list', 'Import your medicines from Excel or add them one by one, then publish.', '/admin/medicines'),
    ...(prices ? [required('prices', false, 'Remove the demo prices', 'Use “Remove all demo data” above, or delete them one by one.', '/admin/pricing')] : []),
    required('privacy', !!s.privacyContactEmail && ![s.privacyContactName, s.privacyContactEmail, s.metaDescription, s.announcement, s.heroHeading, s.heroText].some(isLeftover), 'Set your privacy contact and home page text', 'Who answers questions about personal data, with no demo wording left.', '/admin/settings'),
    required('address', !isLocal(s.siteUrl), 'Set your website address', 'The domain you own. The QR code opens this address.', '/admin/settings'),
    required('order', !!s.orderCheckedOn, 'Read the signed UP FSDA order', 'Get a copy from your Drug Inspector, then record it below.', '#record'),
    required('confirmation', !!s.confirmedOn, 'Get the website confirmed', 'Ask your Drug Inspector to confirm the address and format, then record the reply below.', '#record'),
    { id: 'logo', done: !!profile.logoId && !profile.isDemo, required: false, label: 'Upload your logo', help: 'Optional. It appears on the website, reports and QR poster.', to: '/admin/profile' },
  ];
  return {
    live: !s.demoMode,
    siteUrl: s.siteUrl,
    launchedAt: s.launchedAt?.toISOString() ?? null,
    checks,
    demo: { profile: profile.isDemo, licence: !!licence?.isDemo, pharmacists: demoPharmacists, medicines, prices },
    record: {
      orderReference: s.orderReference, orderSource: s.orderSource, orderCheckedOn: day(s.orderCheckedOn),
      confirmedBy: s.confirmedBy, confirmationReference: s.confirmationReference, confirmedOn: day(s.confirmedOn),
    },
  };
}

export async function setLive(req: Request, live: boolean) {
  const state = await getLaunch();
  if (state.live === live) return state;
  const missing = state.checks.filter((c) => c.required && !c.done);
  if (live && missing.length) throw new HttpError(409, `Finish these first: ${missing.map((c) => c.label.toLowerCase()).join('; ')}.`);
  await db.websiteSettings.update({ where: { id: 1 }, data: { demoMode: !live, launchedAt: live ? new Date() : null } });
  await audit(req, { action: 'updated', entity: 'Go live', summary: live ? 'Website went live' : 'Website returned to preview' });
  return getLaunch();
}

/** Deletes every made-up record and its files. The profile stays, still marked, for the owner to overwrite. */
export async function removeDemoData(req: Request) {
  const demo = { where: { isDemo: true } };
  const files = await db.$transaction(async (tx) => {
    const profile = await tx.pharmacyProfile.findUniqueOrThrow({ where: { id: 1 } });
    const s = await tx.websiteSettings.findUniqueOrThrow({ where: { id: 1 } });
    const licences = await tx.pharmacyLicence.findMany(demo);
    const pharmacists = await tx.pharmacist.findMany(demo);
    const ids = [profile.isDemo ? profile.logoId : null, ...licences.map((l) => l.documentId), ...pharmacists.flatMap((p) => [p.photoId, p.registrationDocId])].filter((id) => id !== null);
    const gone = {
      medicines: (await tx.medicine.deleteMany(demo)).count,
      prices: (await tx.hospitalPricing.deleteMany(demo)).count,
      pharmacists: (await tx.pharmacist.deleteMany(demo)).count,
      licences: (await tx.pharmacyLicence.deleteMany(demo)).count,
    };
    if (profile.isDemo) await tx.pharmacyProfile.update({ where: { id: 1 }, data: { logoId: null } });
    const blank = Object.fromEntries((['privacyContactName', 'privacyContactEmail', 'metaDescription', 'announcement'] as const).filter((k) => isLeftover(s[k])).map((k) => [k, '']));
    if (Object.keys(blank).length) await tx.websiteSettings.update({ where: { id: 1 }, data: blank });
    // A file the owner has since used on a real record is kept.
    const unused = { id: { in: ids }, logoFor: { none: {} }, licences: { none: {} }, photoFor: { none: {} }, registrations: { none: {} } };
    const documents = await tx.uploadedDocument.findMany({ where: unused });
    await tx.uploadedDocument.deleteMany({ where: unused });
    await audit(req, { action: 'deleted', entity: 'Demo data', summary: `Demo data removed: ${gone.medicines} medicines, ${gone.pharmacists} pharmacists, ${gone.licences} licences, ${gone.prices} prices` }, tx);
    return documents;
  }, { timeout: 30_000 });
  await Promise.all(files.map((f) => storage.remove(f.storageKey).catch((e) => console.error(`Could not remove ${f.storageKey}:`, e))));
}
