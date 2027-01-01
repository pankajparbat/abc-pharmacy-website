import { Router, type Request, type Response } from 'express';
import multer from 'multer';
import { z } from 'zod';
import {
  DOCUMENT_KINDS, launchRecordSchema, licenceSchema, medicineSchema, pharmacistSchema, pricingSchema, profileSchema, publishSchema, settingsSchema,
  STOCK_LABEL, STOCK_STATUSES, stockUpdateSchema, type DocumentKind,
} from '../../shared/schemas.ts';
import type { Prisma } from '../../generated/prisma/client.ts';
import { requireAdmin } from '../auth.ts';
import { db, getProfile, getSettings } from '../db.ts';
import { HttpError, idParam, paging, parse, query, uuidParam } from '../http.ts';
import { audit, changesBetween } from '../services/audit.ts';
import { requireKind, saveDocument, sendDocument } from '../services/documents.ts';
import { importMedicines, medicineTemplate } from '../services/import.ts';
import { getLaunch, removeDemoData, resolveDemo, setLive } from '../services/launch.ts';
import { qrPdf, qrPng, stockUrl } from '../services/qr.ts';
import { emailConfigured } from '../services/reminders.ts';
import { historyPdf, historyXlsx, licencePdf, pharmacistPdf, pricingPdf, profilePdf, stockPdf, stockXlsx } from '../services/reports.ts';
import { storage } from '../services/storage.ts';
import { disclosureTiming, itemLabel, loadDraft, previewDisclosure, publishDisclosure } from '../services/stock.ts';

export const adminRoutes = Router();
adminRoutes.use(requireAdmin);
adminRoutes.use((_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

const date = (v: string | null) => (v ? new Date(`${v}T00:00:00Z`) : null);

// ---------- Dashboard ----------
adminRoutes.get('/dashboard', async (_req, res) => {
  const soon = new Date(Date.now() + 90 * 24 * 3600_000);
  const [launch, settings, preview, disclosures, activity, licence, pharmacists] = await Promise.all([
    getLaunch(),
    getSettings(),
    previewDisclosure(),
    db.stockDisclosure.findMany({ orderBy: { version: 'desc' }, take: 6, omit: { snapshot: true, changes: true } }),
    db.auditLog.findMany({ orderBy: { id: 'desc' }, take: 6, omit: { changes: true, ip: true } }),
    db.pharmacyLicence.findUnique({ where: { id: 1 } }),
    db.pharmacist.findMany(),
  ]);
  const expiring = [
    ...(licence?.validUntil && licence.validUntil <= soon ? [{ label: 'Your drug licence', date: licence.validUntil, to: '/admin/licence' }] : []),
    ...pharmacists.filter((p) => p.registrationValidTo && p.registrationValidTo <= soon).map((p) => ({ label: `${p.fullName}’s registration`, date: p.registrationValidTo!, to: '/admin/pharmacists' })),
  ];
  res.json({
    counts: preview.counts,
    unpublishedChanges: preview.changes.length,
    problems: preview.problems.length,
    timing: disclosureTiming(preview.lastPublishedAt, settings),
    disclosures,
    activity,
    expiring,
    launch,
  });
});

// ---------- Profile ----------
adminRoutes.get('/profile', async (_req, res) => void res.json(await getProfile()));
adminRoutes.put('/profile', async (req, res) => {
  const input = parse(profileSchema, req.body);
  await requireKind(input.logoId, 'LOGO', 'logoId');
  const before = await getProfile();
  input.isDemo = await resolveDemo(before, input);
  const row = await db.pharmacyProfile.update({ where: { id: 1 }, data: input });
  await audit(req, { action: 'updated', entity: 'Pharmacy profile', summary: 'Pharmacy profile updated', changes: changesBetween(before, input) });
  res.json(row);
});

// ---------- Licences and pharmacists ----------
type CheckState = { verification: string; verifiedOn: Date | null };
/** A recorded check covers the details as they were. Changing them needs a new check date. */
function requireFreshCheck(before: (CheckState & Record<string, unknown>) | null, after: CheckState & Record<string, unknown>, keys: string[]) {
  if (!before || before.verification !== 'INDEPENDENTLY_CHECKED' || after.verification !== 'INDEPENDENTLY_CHECKED') return;
  const changed = Object.keys(changesBetween(before, Object.fromEntries(keys.map((k) => [k, after[k]])))).length > 0;
  if (changed && before.verifiedOn?.getTime() === after.verifiedOn?.getTime())
    throw new HttpError(422, 'Check the highlighted fields', {
      verifiedOn: 'These details changed after the last check. Check them again and enter the new date, or mark them as owner-submitted.',
    });
}

adminRoutes.get('/licence', async (_req, res) => void res.json(await db.pharmacyLicence.findUnique({ where: { id: 1 }, include: { document: { select: { originalName: true } } } })));
adminRoutes.put('/licence', async (req, res) => {
  const input = parse(licenceSchema, req.body);
  await requireKind(input.documentId, 'DRUG_LICENCE', 'documentId');
  const before = await db.pharmacyLicence.findUnique({ where: { id: 1 } });
  const data = { ...input, isDemo: await resolveDemo(before, input), issueDate: date(input.issueDate), validUntil: date(input.validUntil), verifiedOn: date(input.verifiedOn) };
  requireFreshCheck(before, data, ['numbers', 'licenceHolder', 'premisesAddress', 'validUntil']);
  const row = await db.pharmacyLicence.upsert({ where: { id: 1 }, create: data, update: data });
  await audit(req, { action: before ? 'updated' : 'created', entity: 'Licence', entityId: 1, summary: `Drug licence ${before ? 'updated' : 'added'}`, changes: before ? changesBetween(before, data) : undefined });
  res.json(row);
});

adminRoutes.get('/pharmacists', async (_req, res) => void res.json(await db.pharmacist.findMany({ orderBy: { id: 'asc' }, include: { registrationDoc: { select: { originalName: true } } } })));
async function savePharmacist(req: Request, res: Response, id?: number) {
  const input = parse(pharmacistSchema, req.body);
  await requireKind(input.photoId, 'PHARMACIST_PHOTO', 'photoId');
  await requireKind(input.registrationDocId, 'PHARMACIST_REGISTRATION', 'registrationDocId');
  const before = id ? await db.pharmacist.findUniqueOrThrow({ where: { id } }) : null;
  const data = { ...input, isDemo: await resolveDemo(before, input), registrationValidTo: date(input.registrationValidTo), consentRecordedOn: date(input.consentRecordedOn), verifiedOn: date(input.verifiedOn) };
  requireFreshCheck(before, data, ['fullName', 'registrationNumber', 'council', 'registrationValidTo']);
  const row = id ? await db.pharmacist.update({ where: { id }, data }) : await db.pharmacist.create({ data });
  await audit(req, { action: id ? 'updated' : 'created', entity: 'Pharmacist', entityId: row.id, summary: `Pharmacist ${row.fullName} ${id ? 'updated' : 'added'}`, changes: before ? changesBetween(before, data) : undefined });
  res.status(id ? 200 : 201).json(row);
}
adminRoutes.post('/pharmacists', (req, res) => savePharmacist(req, res));
adminRoutes.put('/pharmacists/:id', (req, res) => savePharmacist(req, res, idParam(req)));
adminRoutes.delete('/pharmacists/:id', async (req, res) => {
  const row = await db.pharmacist.delete({ where: { id: idParam(req) } });
  await audit(req, { action: 'deleted', entity: 'Pharmacist', entityId: row.id, summary: `Pharmacist ${row.fullName} deleted` });
  res.status(204).end();
});

// ---------- Documents ----------
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024, files: 1, fields: 4 } });
const usage = { _count: { select: { logoFor: true, licences: true, photoFor: true, registrations: true } } } as const;
const inUse = (d: { _count: Record<string, number> }) => Object.values(d._count).some(Boolean);

adminRoutes.get('/documents', async (_req, res) => {
  const rows = await db.uploadedDocument.findMany({ orderBy: { createdAt: 'desc' }, include: usage, omit: { storageKey: true } });
  res.json(rows.map(({ _count, ...d }) => ({ ...d, inUse: inUse({ _count }) })));
});
adminRoutes.post('/documents', upload.single('file'), async (req, res) => {
  const kind = parse(z.enum(Object.keys(DOCUMENT_KINDS) as [DocumentKind, ...DocumentKind[]]), req.body?.kind);
  if (!req.file) throw new HttpError(422, 'Choose a file to upload');
  const doc = await saveDocument(kind, req.file, req.admin.email);
  await audit(req, { action: 'uploaded', entity: 'Document', entityId: doc.id, summary: `${DOCUMENT_KINDS[kind].label} uploaded: ${doc.originalName}` });
  res.status(201).json({ id: doc.id, originalName: doc.originalName, mimeType: doc.mimeType, sizeBytes: doc.sizeBytes });
});
adminRoutes.get('/documents/:id/file', async (req, res) => {
  const doc = await db.uploadedDocument.findUniqueOrThrow({ where: { id: uuidParam(req) } });
  await sendDocument(res, doc, { cache: 'no-store', download: req.query.download === '1' });
});
adminRoutes.delete('/documents/:id', async (req, res) => {
  const id = uuidParam(req);
  const doc = await db.uploadedDocument.findUniqueOrThrow({ where: { id }, include: usage });
  if (inUse(doc)) throw new HttpError(409, 'This file is in use. Remove it from the record that uses it first.');
  await storage.remove(doc.storageKey);
  await db.uploadedDocument.delete({ where: { id } });
  await audit(req, { action: 'deleted', entity: 'Document', entityId: id, summary: `${DOCUMENT_KINDS[doc.kind].label} deleted: ${doc.originalName}` });
  res.status(204).end();
});

// ---------- Medicines ----------
const medicineSearch = (q: string): Prisma.MedicineWhereInput => ({
  AND: q.split(/\s+/).filter(Boolean).map((word) => {
    const contains = { contains: word, mode: 'insensitive' as const };
    return { OR: [{ name: contains }, { brandName: contains }, { genericName: contains }, { manufacturer: contains }, { composition: contains }] };
  }),
});

adminRoutes.get('/medicines', async (req, res) => {
  const { page, size, skip } = paging(req, 25);
  const category = query(req, 'category');
  const where: Prisma.MedicineWhereInput = { isArchived: req.query.archived === '1', ...(category ? { category } : {}), ...medicineSearch(query(req, 'q')) };
  const [items, total, categories, manufacturers] = await Promise.all([
    db.medicine.findMany({ where, orderBy: [{ name: 'asc' }, { id: 'asc' }], skip, take: size, include: { stock: true } }),
    db.medicine.count({ where }),
    db.medicine.findMany({ distinct: ['category'], select: { category: true }, orderBy: { category: 'asc' } }),
    db.medicine.findMany({ distinct: ['manufacturer'], select: { manufacturer: true }, orderBy: { manufacturer: 'asc' } }),
  ]);
  res.json({ items, total, page, pages: Math.max(1, Math.ceil(total / size)), categories: categories.map((c) => c.category), manufacturers: manufacturers.map((m) => m.manufacturer) });
});
const newMedicineSchema = medicineSchema.extend({ status: z.enum(STOCK_STATUSES).default('OUT_OF_STOCK') });
adminRoutes.post('/medicines', async (req, res) => {
  const { status, ...input } = parse(newMedicineSchema, req.body);
  await requireKind(input.photoId, 'MEDICINE_PHOTO', 'photoId');
  const row = await db.medicine.create({ data: { ...input, stock: { create: { status } } } });
  await audit(req, { action: 'created', entity: 'Medicine', entityId: row.id, summary: `${itemLabel(row)} added as ${STOCK_LABEL[status]}` });
  res.status(201).json(row);
});
adminRoutes.put('/medicines/:id', async (req, res) => {
  const id = idParam(req);
  const input = parse(medicineSchema, req.body);
  await requireKind(input.photoId, 'MEDICINE_PHOTO', 'photoId');
  const before = await db.medicine.findUniqueOrThrow({ where: { id } });
  const row = await db.medicine.update({ where: { id }, data: input });
  await audit(req, { action: 'updated', entity: 'Medicine', entityId: id, summary: `${itemLabel(row)} updated`, changes: changesBetween(before, input) });
  res.json(row);
});
for (const isArchived of [true, false]) {
  adminRoutes.post(`/medicines/:id/${isArchived ? 'archive' : 'restore'}`, async (req, res) => {
    const row = await db.medicine.update({ where: { id: idParam(req) }, data: { isArchived } });
    await audit(req, { action: isArchived ? 'archived' : 'restored', entity: 'Medicine', entityId: row.id, summary: `${itemLabel(row)} ${isArchived ? 'archived' : 'restored'}` });
    res.status(204).end();
  });
}

adminRoutes.get('/medicines/template.xlsx', async (_req, res) => send(res, await medicineTemplate(), 'medicine-list.xlsx'));
/** Without apply=1 this only reports what the import would do. */
adminRoutes.post('/medicines/import', upload.single('file'), async (req, res) => {
  if (!req.file) throw new HttpError(422, 'Choose an Excel file');
  res.json(await importMedicines(req, req.file.buffer, req.body?.apply === '1'));
});

// ---------- Stock ----------
adminRoutes.get('/stock', async (_req, res) => void res.json(await loadDraft()));
adminRoutes.put('/stock', async (req, res) => {
  const { items } = parse(stockUpdateSchema, req.body);
  const ids = items.map((i) => i.medicineId);
  if (new Set(ids).size !== ids.length) throw new HttpError(422, 'The same medicine was sent twice');
  const existing = await db.medicine.findMany({ where: { id: { in: ids }, isArchived: false }, include: { stock: true } });
  if (existing.length !== ids.length) throw new HttpError(409, 'Some medicines were archived meanwhile. Reload the page.');
  const updatedAt = new Date();
  await db.$transaction(
    items.map(({ medicineId, ...data }) =>
      db.medicineStock.upsert({ where: { medicineId }, update: { ...data, updatedAt }, create: { medicineId, ...data, updatedAt } }),
    ),
  );
  const byId = new Map(existing.map((m) => [m.id, m]));
  const describe = (s: { status: keyof typeof STOCK_LABEL; quantity: number | null } | null) =>
    s ? `${STOCK_LABEL[s.status]}${s.quantity === null ? '' : `, ${s.quantity}`}` : '';
  const changes = Object.fromEntries(
    items
      .map((i) => [itemLabel(byId.get(i.medicineId)!), { from: describe(byId.get(i.medicineId)!.stock), to: describe(i) }] as const)
      .filter(([, c]) => c.from !== c.to),
  );
  await audit(req, { action: 'updated', entity: 'Stock', summary: `Stock updated for ${items.length} ${items.length === 1 ? 'medicine' : 'medicines'}`, changes });
  res.json(await loadDraft());
});

// ---------- Weekly disclosure ----------
adminRoutes.get('/disclosures/preview', async (_req, res) => {
  const [preview, settings] = await Promise.all([previewDisclosure(), getSettings()]);
  res.json({ ...preview, timing: disclosureTiming(preview.lastPublishedAt, settings) });
});
adminRoutes.post('/disclosures', async (req, res) => {
  const { draftHash, note } = parse(publishSchema, req.body);
  res.status(201).json(await publishDisclosure(req, draftHash, note));
});
adminRoutes.get('/disclosures', async (req, res) => {
  const { page, size, skip } = paging(req, 20);
  const [items, total] = await Promise.all([
    db.stockDisclosure.findMany({ orderBy: { version: 'desc' }, skip, take: size, omit: { snapshot: true, changes: true } }),
    db.stockDisclosure.count(),
  ]);
  res.json({ items, total, page, pages: Math.max(1, Math.ceil(total / size)) });
});
adminRoutes.get('/disclosures/:id', async (req, res) => void res.json(await db.stockDisclosure.findUniqueOrThrow({ where: { version: idParam(req) } })));

// ---------- Pricing ----------
const priceRow = (r: Prisma.HospitalPricingGetPayload<object>) => ({ ...r, ptr: r.ptr.toFixed(2), ptc: r.ptc.toFixed(2) });
adminRoutes.get('/pricing', async (_req, res) => {
  const [rows, settings, profile] = await Promise.all([db.hospitalPricing.findMany({ orderBy: [{ brandName: 'asc' }, { id: 'asc' }] }), getSettings(), getProfile()]);
  res.json({ enabled: settings.pricingEnabled, type: profile.type, items: rows.map(priceRow) });
});
adminRoutes.put('/pricing/enabled', async (req, res) => {
  const { enabled } = parse(z.object({ enabled: z.boolean() }), req.body);
  await db.websiteSettings.update({ where: { id: 1 }, data: { pricingEnabled: enabled } });
  await audit(req, { action: 'updated', entity: 'Pricing', summary: `Public pricing page turned ${enabled ? 'on' : 'off'}` });
  res.json({ enabled });
});
async function savePrice(req: Request, res: Response, id?: number) {
  const input = parse(pricingSchema, req.body);
  const before = id ? await db.hospitalPricing.findUniqueOrThrow({ where: { id } }) : null;
  const row = id ? await db.hospitalPricing.update({ where: { id }, data: input }) : await db.hospitalPricing.create({ data: input });
  const next = { ...input, ptr: input.ptr.toFixed(2), ptc: input.ptc.toFixed(2) };
  await audit(req, { action: id ? 'updated' : 'created', entity: 'Pricing', entityId: row.id, summary: `Price for ${row.brandName} ${id ? 'updated' : 'added'}`, changes: before ? changesBetween(priceRow(before), next) : undefined });
  res.status(id ? 200 : 201).json(priceRow(row));
}
adminRoutes.post('/pricing', (req, res) => savePrice(req, res));
adminRoutes.put('/pricing/:id', (req, res) => savePrice(req, res, idParam(req)));
adminRoutes.delete('/pricing/:id', async (req, res) => {
  const row = await db.hospitalPricing.delete({ where: { id: idParam(req) } });
  await audit(req, { action: 'deleted', entity: 'Pricing', entityId: row.id, summary: `Price for ${row.brandName} deleted` });
  res.status(204).end();
});

// ---------- Settings ----------
adminRoutes.get('/settings', async (_req, res) => void res.json({ ...(await getSettings()), emailConfigured }));
adminRoutes.put('/settings', async (req, res) => {
  const input = parse(settingsSchema, req.body);
  const data = { ...input, privacyUpdatedOn: date(input.privacyUpdatedOn) };
  const before = await getSettings();
  const row = await db.websiteSettings.update({ where: { id: 1 }, data });
  await audit(req, { action: 'updated', entity: 'Website settings', summary: 'Website settings updated', changes: changesBetween(before, data) });
  res.json({ ...row, emailConfigured });
});

// ---------- Demo data and going live ----------
adminRoutes.get('/launch', async (_req, res) => void res.json(await getLaunch()));
adminRoutes.post('/launch', async (req, res) => {
  const { live } = parse(z.object({ live: z.boolean() }), req.body);
  res.json(await setLive(req, live));
});
adminRoutes.put('/launch/record', async (req, res) => {
  const input = parse(launchRecordSchema, req.body);
  const before = await getSettings();
  if (!before.demoMode && !(input.orderCheckedOn && input.confirmedOn)) throw new HttpError(409, 'The website is live, so both records must stay complete.');
  const data = { ...input, orderCheckedOn: date(input.orderCheckedOn), confirmedOn: date(input.confirmedOn) };
  await db.websiteSettings.update({ where: { id: 1 }, data });
  await audit(req, { action: 'updated', entity: 'Go live', summary: 'Record of the UP FSDA order updated', changes: changesBetween(before, data) });
  res.json(await getLaunch());
});
adminRoutes.delete('/demo-data', async (req, res) => {
  await removeDemoData(req);
  res.json(await getLaunch());
});

// ---------- Activity ----------
adminRoutes.get('/activity', async (req, res) => {
  const { page, size, skip } = paging(req, 30);
  const entity = query(req, 'entity');
  const q = query(req, 'q');
  const where: Prisma.AuditLogWhereInput = { ...(entity ? { entity } : {}), ...(q ? { summary: { contains: q, mode: 'insensitive' } } : {}) };
  const [items, total, entities] = await Promise.all([
    db.auditLog.findMany({ where, orderBy: { id: 'desc' }, skip, take: size }),
    db.auditLog.count({ where }),
    db.auditLog.findMany({ distinct: ['entity'], select: { entity: true }, orderBy: { entity: 'asc' } }),
  ]);
  res.json({ items, total, page, pages: Math.max(1, Math.ceil(total / size)), entities: entities.map((e) => e.entity) });
});

// ---------- QR and reports ----------
const send = (res: Response, body: Buffer, filename: string, inline = false) => {
  const type = filename.endsWith('.pdf') ? 'application/pdf' : filename.endsWith('.png') ? 'image/png' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  res.set({ 'Content-Type': type, 'Content-Disposition': `${inline ? 'inline' : 'attachment'}; filename="${filename}"` }).send(body);
};
adminRoutes.get('/qr', async (_req, res) => {
  const { siteUrl } = await getSettings();
  res.json({ url: stockUrl(siteUrl), localOnly: /localhost|127\.0\.0\.1/.test(siteUrl) });
});
adminRoutes.get('/qr/code.png', async (req, res) => send(res, await qrPng(), 'medicine-stock-qr.png', req.query.inline === '1'));
adminRoutes.get('/qr/card.pdf', async (_req, res) => send(res, await qrPdf('card'), 'medicine-stock-qr-card.pdf'));
adminRoutes.get('/qr/poster.pdf', async (req, res) => send(res, await qrPdf('poster'), 'medicine-stock-qr-poster.pdf', req.query.inline === '1'));

const versionOf = (req: Request) => {
  const v = Number(req.query.version);
  return Number.isInteger(v) && v > 0 && v < 2_147_483_647 ? v : undefined;
};
const reports: Record<string, (req: Request) => Promise<{ body: Buffer; filename: string }>> = {
  'profile.pdf': async () => ({ body: await profilePdf(), filename: 'pharmacy-profile.pdf' }),
  'licence.pdf': async () => ({ body: await licencePdf(), filename: 'licence-details.pdf' }),
  'pharmacists.pdf': async () => ({ body: await pharmacistPdf(), filename: 'pharmacist-details.pdf' }),
  'stock.pdf': async (req) => {
    const { pdf, version } = await stockPdf(versionOf(req));
    return { body: pdf, filename: `medicine-stock-v${version}.pdf` };
  },
  'stock.xlsx': async (req) => {
    const { xlsx, version } = await stockXlsx(versionOf(req));
    return { body: xlsx, filename: `medicine-stock-v${version}.xlsx` };
  },
  'history.pdf': async () => ({ body: await historyPdf(), filename: 'disclosure-history.pdf' }),
  'history.xlsx': async () => ({ body: await historyXlsx(), filename: 'disclosure-history.xlsx' }),
  'pricing.pdf': async () => ({ body: await pricingPdf(), filename: 'medicine-pricing.pdf' }),
};
adminRoutes.get('/reports/:name', async (req, res) => {
  const name = String(req.params.name);
  if (!Object.hasOwn(reports, name)) throw new HttpError(404, 'Not found');
  const { body, filename } = await reports[name]!(req);
  await audit(req, { action: 'downloaded', entity: 'Report', summary: `Downloaded ${filename}` });
  send(res, body, filename);
});
