import ExcelJS from 'exceljs';
import { DAYS, STOCK_LABEL, type OpeningHours } from '../../shared/schemas.ts';
import type { SnapshotItem, StockChange } from '../../shared/types.ts';
import type { PharmacyProfile } from '../../generated/prisma/client.ts';
import { db, getProfile, getSettings } from '../db.ts';
import { HttpError } from '../http.ts';
import { COLUMNS, DEMO_COLUMN, DEMO_MARK } from './import.ts';
import { facts, formatDate, formatDateTime, heading, report, table, type Brand } from './pdf.ts';
import { storage } from './storage.ts';

export const addressOf = (p: PharmacyProfile) =>
  [p.addressLine1, p.addressLine2, p.city, p.district !== p.city && p.district, `${p.state} ${p.pincode}`].filter(Boolean).join(', ');

export async function getBrand(): Promise<Brand & { profile: PharmacyProfile }> {
  const [profile, settings] = await Promise.all([getProfile(), getSettings()]);
  const doc = profile.logoId ? await db.uploadedDocument.findUnique({ where: { id: profile.logoId } }) : null;
  const logo = doc ? await storage.get(doc.storageKey).catch(() => null) : null;
  return { profile, name: profile.name, address: addressOf(profile), phone: profile.phone, logo, mark: !settings.demoMode ? null : profile.isDemo ? DEMO_MARK : 'NOT LIVE YET' };
}

const clock = (t: string) => {
  const [h, m] = t.split(':').map(Number) as [number, number];
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
};

type LicenceNumber = { type: string; number: string };
type Checked = { verification: string; verificationSource: string | null; verificationReference: string | null; verifiedOn: Date | null };
const recordType = (r: { isDemo: boolean }): [string, string | null] => ['Record type', r.isDemo ? `${DEMO_MARK}: made up for testing, not genuine` : null];
const checkedText = (v: Checked) =>
  v.verification === 'INDEPENDENTLY_CHECKED'
    ? `The pharmacy records that this was checked on ${formatDate(v.verifiedOn)} against ${v.verificationSource}. Reference: ${v.verificationReference}`
    : 'Submitted by the pharmacy owner. Not independently checked.';

export async function profilePdf() {
  const brand = await getBrand();
  const p = brand.profile;
  return report(brand, 'Pharmacy profile', `Last updated ${formatDateTime(p.updatedAt)}`, (doc) => {
    facts(doc, [
      recordType(p),
      ['Pharmacy name', p.name],
      ['Type', p.type === 'HOSPITAL' ? 'Hospital or in-patient pharmacy' : 'Retail pharmacy'],
      ['Hospital', p.type === 'HOSPITAL' ? p.hospitalName : null],
      ['Owner', p.ownerName],
      ['Established', p.establishedYear?.toString()],
      ['Address', brand.address],
      ['Phone', p.phone],
      ['WhatsApp', p.whatsapp],
      ['Email', p.email],
    ]);
    heading(doc, 'Opening hours');
    facts(doc, (p.openingHours as OpeningHours).map((d) => [DAYS[d.day]!, d.closed ? 'Closed' : `${clock(d.open)} to ${clock(d.close)}`]));
    if (p.about) {
      heading(doc, 'About');
      doc.font('regular').fontSize(10).fillColor('#26364d').text(p.about, { lineGap: 3 });
    }
  }, { demo: p.isDemo });
}

export async function licencePdf() {
  const [brand, l] = await Promise.all([getBrand(), db.pharmacyLicence.findUnique({ where: { id: 1 } })]);
  if (!l) throw new HttpError(404, 'Add your drug licence first');
  return report(brand, 'Drug licence details', `Last updated ${formatDateTime(l.updatedAt)}`, (doc) => {
    heading(doc, 'Licence numbers');
    facts(doc, (l.numbers as LicenceNumber[]).map((n) => [n.type, n.number]));
    heading(doc, 'Details');
    facts(doc, [
      recordType(l),
      ['Pharmacy name', brand.name],
      ['Licence holder', l.licenceHolder],
      ['Licensed premises', l.premisesAddress],
      ['Issuing authority', l.issuingAuthority],
      ['Issue date', formatDate(l.issueDate)],
      ['Valid or retained until', formatDate(l.validUntil)],
      ['Shown on website', l.isPublished ? 'Yes' : 'No'],
      ['Information status', checkedText(l)],
    ]);
  }, { demo: l.isDemo });
}

export async function pharmacistPdf() {
  const [brand, rows] = await Promise.all([getBrand(), db.pharmacist.findMany({ orderBy: { id: 'asc' }, include: { photo: true } })]);
  const photos = await Promise.all(rows.map((r) => (r.photo ? storage.get(r.photo.storageKey).catch(() => null) : null)));
  return report(brand, 'Registered pharmacist details', `${rows.length} ${rows.length === 1 ? 'pharmacist' : 'pharmacists'} on record`, (doc) => {
    rows.forEach((r, i) => {
      heading(doc, r.fullName);
      const photo = photos[i];
      if (photo) {
        if (doc.y > doc.page.height - 200) doc.addPage();
        doc.image(photo, doc.page.margins.left, doc.y, { fit: [90, 110] });
        doc.y += 120;
      }
      facts(doc, [
        recordType(r),
        ['Registration number', r.registrationNumber],
        ['State Pharmacy Council', r.council],
        ['Qualification', r.qualification],
        ['Duty hours', r.dutyHours],
        ['Registration valid until', formatDate(r.registrationValidTo)],
        ['Shown on website', r.isPublished ? 'Yes' : 'No'],
        ['Information status', checkedText(r)],
      ]);
    });
  }, { demo: rows.some((r) => r.isDemo) });
}

async function disclosure(version?: number) {
  const row = await db.stockDisclosure.findFirst({ where: version ? { version } : {}, orderBy: { version: 'desc' } });
  if (!row) throw new HttpError(404, version ? 'That version does not exist' : 'Publish a stock disclosure first');
  return { row, items: row.snapshot as unknown as SnapshotItem[] };
}

export async function stockPdf(version?: number) {
  const [brand, { row, items }] = await Promise.all([getBrand(), disclosure(version)]);
  const pdf = await report(
    brand,
    'Medicine stock',
    `Version ${row.version}, published ${formatDateTime(row.publishedAt)}. ${row.itemCount} medicines: ${row.inStockCount} in stock, ${row.limitedCount} limited, ${row.outOfStockCount} out of stock.`,
    (doc) =>
      table(
        doc,
        [
          { label: 'Medicine', width: 17, bold: true },
          { label: 'Brand', width: 11 },
          { label: 'Generic name', width: 16 },
          { label: 'Manufacturer', width: 15 },
          { label: 'Composition', width: 19 },
          { label: 'Strength', width: 9 },
          { label: 'Form', width: 9.5 },
          { label: 'Pack', width: 10 },
          { label: 'Stock', width: 10.5, bold: true },
          { label: 'Updated', width: 9 },
        ],
        items.map((i) => [
          i.name, i.brandName, i.genericName, i.manufacturer, i.composition, i.strength, i.dosageForm, i.packSize, STOCK_LABEL[i.status],
          new Date(i.updatedAt).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: '2-digit' }),
        ]),
      ),
    { landscape: true, demo: row.isDemo },
  );
  return { pdf, version: row.version };
}

const history = () => db.stockDisclosure.findMany({ orderBy: { version: 'desc' }, omit: { snapshot: true } });
export async function historyPdf() {
  const [brand, rows] = await Promise.all([getBrand(), history()]);
  return report(brand, 'Weekly disclosure history', `${rows.length} published ${rows.length === 1 ? 'version' : 'versions'}`, (doc) =>
    table(
      doc,
      [
        { label: 'Version', width: 7, bold: true },
        { label: 'Published', width: 20 },
        { label: 'Published by', width: 24 },
        { label: 'Medicines', width: 9, align: 'right' },
        { label: 'In stock', width: 8, align: 'right' },
        { label: 'Limited', width: 8, align: 'right' },
        { label: 'Out', width: 6, align: 'right' },
        { label: 'Changes', width: 8, align: 'right' },
        { label: 'Note', width: 22 },
      ],
      rows.map((r) => [
        String(r.version), formatDateTime(r.publishedAt), r.publishedBy, String(r.itemCount), String(r.inStockCount), String(r.limitedCount),
        String(r.outOfStockCount), String((r.changes as unknown as StockChange[]).length), [r.isDemo && `${DEMO_MARK}.`, r.note].filter(Boolean).join(' '),
      ]),
    ), { landscape: true, demo: rows.length > 0 && rows.every((r) => r.isDemo) });
}

export async function pricingPdf() {
  const [brand, rows] = await Promise.all([getBrand(), db.hospitalPricing.findMany({ orderBy: [{ brandName: 'asc' }] })]);
  return report(brand, 'Medicine pricing', 'PTR: price to retail, which the pharmacy pays. PTC: price to consumer. Prices in ₹.', (doc) =>
    table(
      doc,
      [
        { label: 'Manufacturer', width: 22 }, { label: 'Brand name', width: 18, bold: true }, { label: 'Generic name', width: 26 },
        { label: 'Pack', width: 12 }, { label: 'PTR (₹)', width: 10, align: 'right' }, { label: 'PTC (₹)', width: 10, align: 'right' },
      ],
      rows.map((r) => [r.manufacturer, r.brandName, r.genericName, r.packSize, r.ptr.toFixed(2), r.ptc.toFixed(2)]),
    ), { demo: rows.some((r) => r.isDemo) });
}

async function workbook(sheet: string, preface: string[], columns: { header: string; width: number; numFmt?: string }[], rows: (string | number | Date | null)[][]) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(sheet, { views: [{ state: 'frozen', ySplit: preface.length + 2 }] });
  preface.forEach((t, i) => {
    ws.addRow([t]).font = { bold: i === 0, size: i === 0 ? 14 : 10, color: { argb: i === 0 ? 'FF0B2545' : 'FF5B6B82' } };
  });
  ws.addRow([]);
  const head = ws.addRow(columns.map((c) => c.header));
  head.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0B2545' } };
  });
  columns.forEach((c, i) => Object.assign(ws.getColumn(i + 1), { width: c.width, ...(c.numFmt ? { numFmt: c.numFmt } : {}) }));
  rows.forEach((r) => ws.addRow(r));
  ws.autoFilter = { from: { row: head.number, column: 1 }, to: { row: head.number, column: columns.length } };
  return Buffer.from(await wb.xlsx.writeBuffer());
}

// Excel has no time zones, so times are written as Indian wall-clock time.
const excelIst = (d: Date | string) => new Date(new Date(d).getTime() + 5.5 * 3600_000);

export async function stockXlsx(version?: number) {
  const [brand, { row, items }] = await Promise.all([getBrand(), disclosure(version)]);
  const xlsx = await workbook(
    'Medicine stock',
    [brand.name, `${row.isDemo ? `${DEMO_MARK}, not genuine. ` : ''}Version ${row.version}, published ${formatDateTime(row.publishedAt)}`],
    [
      ...COLUMNS.map(({ header, width }) => ({ header, width })),
      { header: 'Last updated (IST)', width: 20, numFmt: 'dd-mmm-yyyy hh:mm' },
      ...(row.isDemo ? [{ header: DEMO_COLUMN, width: 16 }] : []),
    ],
    items.map((i) => [
      i.name, i.brandName, i.genericName, i.manufacturer, i.composition, i.strength, i.dosageForm, i.packSize, i.category,
      i.prescriptionRequired ? 'Yes' : 'No', STOCK_LABEL[i.status], i.quantity, excelIst(i.updatedAt), ...(row.isDemo ? [i.isDemo ? DEMO_MARK : 'Pharmacy data'] : []),
    ]),
  );
  return { xlsx, version: row.version };
}

export async function historyXlsx() {
  const [brand, rows] = await Promise.all([getBrand(), history()]);
  return workbook(
    'Disclosure history',
    [brand.name, `${rows.length} published versions`],
    [
      { header: 'Version', width: 10 }, { header: 'Published (IST)', width: 22, numFmt: 'dd-mmm-yyyy hh:mm' }, { header: 'Published by', width: 36 }, { header: 'Medicines', width: 12 },
      { header: 'In stock', width: 10 }, { header: 'Limited', width: 10 }, { header: 'Out of stock', width: 14 }, { header: 'Changes', width: 10 },
      { header: 'Note', width: 40 }, { header: 'Checksum (SHA-256)', width: 68 },
    ],
    rows.map((r) => [
      r.version, excelIst(r.publishedAt), r.publishedBy, r.itemCount, r.inStockCount, r.limitedCount, r.outOfStockCount,
      (r.changes as unknown as StockChange[]).length, [r.isDemo && `${DEMO_MARK}.`, r.note].filter(Boolean).join(' '), r.checksum,
    ]),
  );
}
