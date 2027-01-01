import { Router } from 'express';
import { STOCK_STATUSES } from '../../shared/schemas.ts';
import type { PublicLicence, PublicMedicine, PublicPharmacist, SnapshotItem, Verification } from '../../shared/types.ts';
import { db, getSettings } from '../db.ts';
import { HttpError, idParam, paging, query, uuidParam } from '../http.ts';
import { findPublicDocument, sendDocument } from '../services/documents.ts';
import { day, fileUrl, getSite } from '../services/site.ts';
import { countStock, publishedStock } from '../services/stock.ts';

export const publicRoutes = Router();
publicRoutes.use((_req, res, next) => {
  res.set('Cache-Control', 'no-cache');
  next();
});

const verification = (v: { verification: Verification['status']; verificationSource: string | null; verificationReference: string | null; verifiedOn: Date | null }): Verification =>
  v.verification === 'INDEPENDENTLY_CHECKED'
    ? { status: v.verification, source: v.verificationSource, reference: v.verificationReference, checkedOn: day(v.verifiedOn) }
    : { status: 'OWNER_SUBMITTED', source: null, reference: null, checkedOn: null };

publicRoutes.get('/site', async (_req, res) => void res.json(await getSite()));

/** Made-up records are shown, with a label, only until the website goes live. */
const visible = async () => ({ isPublished: true, ...((await getSettings()).demoMode ? {} : { isDemo: false }) });

publicRoutes.get('/licence', async (_req, res) => {
  const l = await db.pharmacyLicence.findFirst({ where: { id: 1, ...(await visible()) } });
  const licence: PublicLicence | null = l && {
    isDemo: l.isDemo,
    numbers: l.numbers as PublicLicence['numbers'],
    licenceHolder: l.licenceHolder,
    premisesAddress: l.premisesAddress,
    issuingAuthority: l.issuingAuthority,
    issueDate: day(l.issueDate),
    validUntil: day(l.validUntil),
    documentUrl: l.showDocument ? fileUrl(l.documentId) : null,
    verification: verification(l),
    updatedAt: l.updatedAt.toISOString(),
  };
  res.json(licence);
});

publicRoutes.get('/pharmacists', async (_req, res) => {
  const rows = await db.pharmacist.findMany({ where: await visible(), orderBy: { id: 'asc' } });
  res.json(
    rows.map(
      (r): PublicPharmacist => ({
        id: r.id,
        isDemo: r.isDemo,
        fullName: r.fullName,
        registrationNumber: r.registrationNumber,
        council: r.council,
        qualification: r.qualification,
        dutyHours: r.dutyHours,
        // Validity is a claim about the council's register, so it is shown only once checked.
        registrationValidTo: r.verification === 'INDEPENDENTLY_CHECKED' ? day(r.registrationValidTo) : null,
        photoUrl: fileUrl(r.photoId),
        verification: verification(r),
        updatedAt: r.updatedAt.toISOString(),
      }),
    ),
  );
});

const publicItem = ({ quantity, photoId, ...rest }: SnapshotItem, showQuantities: boolean): PublicMedicine =>
  showQuantities ? { ...rest, quantity, photoUrl: fileUrl(photoId) } : { ...rest, photoUrl: fileUrl(photoId) };
const unique = (values: string[]) => [...new Set(values)].sort((a, b) => a.localeCompare(b));

publicRoutes.get('/medicines', async (req, res) => {
  const [stock, settings] = await Promise.all([publishedStock(), getSettings()]);
  const all = stock?.items ?? [];
  const words = query(req, 'q').toLowerCase().split(/\s+/).filter(Boolean);
  const category = query(req, 'category');
  const manufacturer = query(req, 'manufacturer');
  const status = query(req, 'status');
  if (status && !STOCK_STATUSES.includes(status as never)) throw new HttpError(400, 'Unknown stock filter');
  const { page, size, skip } = paging(req, 24);

  // Counts ignore the status filter, so each status option can show how many it would return.
  const matching = all.filter((i) => {
    if (category && i.category !== category) return false;
    if (manufacturer && i.manufacturer !== manufacturer) return false;
    if (!words.length) return true;
    const haystack = `${i.name} ${i.brandName} ${i.genericName} ${i.composition} ${i.manufacturer} ${i.strength}`.toLowerCase();
    return words.every((w) => haystack.includes(w));
  });
  const rows = status ? matching.filter((i) => i.status === status) : matching;
  res.json({
    items: rows.slice(skip, skip + size).map((i) => publicItem(i, settings.showQuantities)),
    total: rows.length,
    page,
    pages: Math.max(1, Math.ceil(rows.length / size)),
    counts: countStock(matching),
    categories: unique(all.map((i) => i.category)),
    manufacturers: unique(all.map((i) => i.manufacturer)),
    publishedAt: stock?.publishedAt ?? null,
    version: stock?.version ?? null,
  });
});

/** A light list for the home page illustration. */
publicRoutes.get('/medicines/glance', async (_req, res) => {
  const items = (await publishedStock())?.items ?? [];
  res.json(items.slice(0, 48).map((i) => ({ id: i.id, name: i.name, status: i.status, isDemo: !!i.isDemo })));
});

publicRoutes.get('/medicines/:id', async (req, res) => {
  const id = idParam(req);
  const [stock, settings] = await Promise.all([publishedStock(), getSettings()]);
  const item = stock?.items.find((i) => i.id === id);
  if (!item) throw new HttpError(404, 'This medicine is not in the published stock');
  res.json(publicItem(item, settings.showQuantities));
});

publicRoutes.get('/pricing', async (req, res) => {
  const settings = await getSettings();
  if (!settings.pricingEnabled) return void res.json({ enabled: false, items: [], updatedAt: null, total: 0, page: 1, pages: 1 });
  const { page, size, skip } = paging(req, 50);
  const q = query(req, 'q');
  const contains = { contains: q, mode: 'insensitive' as const };
  const shown = await visible();
  const where = { ...shown, ...(q ? { OR: [{ brandName: contains }, { genericName: contains }, { manufacturer: contains }] } : {}) };
  const [rows, total, newest] = await Promise.all([
    db.hospitalPricing.findMany({ where, orderBy: [{ brandName: 'asc' }, { id: 'asc' }], skip, take: size }),
    db.hospitalPricing.count({ where }),
    db.hospitalPricing.aggregate({ where: shown, _max: { updatedAt: true } }),
  ]);
  res.json({
    enabled: true,
    items: rows.map((r) => ({ id: r.id, isDemo: r.isDemo, manufacturer: r.manufacturer, brandName: r.brandName, genericName: r.genericName, packSize: r.packSize, ptr: r.ptr.toFixed(2), ptc: r.ptc.toFixed(2) })),
    updatedAt: newest._max.updatedAt,
    total,
    page,
    pages: Math.max(1, Math.ceil(total / size)),
  });
});

publicRoutes.get('/files/:id', async (req, res) => {
  const doc = await findPublicDocument(uuidParam(req));
  if (!doc) throw new HttpError(404, 'Not found');
  // Licence copies are never cached, so hiding one takes effect at once.
  await sendDocument(res, doc, { cache: doc.kind === 'DRUG_LICENCE' ? 'no-store' : 'public, max-age=300' });
});
