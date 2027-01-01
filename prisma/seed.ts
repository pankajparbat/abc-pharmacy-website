// Demo data for development. Every person, number, brand and price here is invented, and every record is
// saved with isDemo: true, which labels it across the website and keeps it off a live one.
import PDFDocument from 'pdfkit';
import sharp from 'sharp';
import type { Prisma } from '../generated/prisma/client.ts';
import { LICENCE_TYPES, type StockStatus } from '../shared/constants.ts';
import type { SnapshotItem } from '../shared/types.ts';
import { hashPassword } from '../server/auth.ts';
import { db } from '../server/db.ts';
import { env, isProduction } from '../server/env.ts';
import { saveDocument } from '../server/services/documents.ts';
import { textPath } from '../server/services/qr.ts';
import { checksum, countStock, diffStock, loadDraft } from '../server/services/stock.ts';

const stop = (message: string): never => {
  console.error(message);
  process.exit(1);
};
if (isProduction) stop('Demo data must not be loaded in production. Use `npm run admin -- create` instead.');
const email = process.env.SEED_ADMIN_EMAIL ?? stop('Set SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD (see .env.example).');
const password = process.env.SEED_ADMIN_PASSWORD ?? stop('Set SEED_ADMIN_PASSWORD (see .env.example).');

if (await db.pharmacyProfile.count()) {
  if (process.argv.includes('--if-empty')) process.exit(0);
  if (!process.argv.includes('--reset')) stop('This database already has data. To erase it and start again: npm run db:seed -- --reset');
  if (!['localhost', '127.0.0.1'].includes(new URL(env.DATABASE_URL).hostname)) stop('--reset only works on a local database.');
  await db.$executeRawUnsafe(
    `TRUNCATE admin_sessions, admin_users, pharmacy_profile, pharmacy_licence, pharmacists, medicine_stock, medicines,
     stock_disclosure_history, hospital_pricing, uploaded_documents, audit_logs, website_settings RESTART IDENTITY CASCADE`,
  );
}

const DAY = 24 * 3600_000;
const now = Date.now();
const day = (iso: string) => new Date(`${iso}T00:00:00Z`);
const daysFromNow = (n: number) => new Date(Math.floor((now + n * DAY) / DAY) * DAY);

await db.adminUser.create({ data: { email, name: 'Demo Owner', passwordHash: await hashPassword(password) } });

// ---------- Files ----------
const logoSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 64 64">
  <rect width="64" height="64" rx="15" fill="#0b2545"/>
  <g transform="rotate(-45 32 32)"><path d="M32 21H21a11 11 0 0 0 0 22h11z" fill="#fff"/><path d="M32 21h11a11 11 0 0 1 0 22H32z" fill="#23b083"/></g></svg>`;
const photoSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="900" viewBox="0 0 72 90">
  <rect width="72" height="90" fill="#dfe8ee"/><circle cx="36" cy="34" r="14" fill="#8fa4b8"/>
  <path d="M8 90c0-20 11-32 28-32s28 12 28 32z" fill="#fff"/><path d="M29 58l7 11 7-11-7-2z" fill="#8fa4b8"/><path d="M36 69v21" stroke="#c4d0db" stroke-width="1"/>
  <rect y="76" width="72" height="14" fill="#b42318"/>${textPath('DEMO', { font: 'semibold', size: 10, cx: 36, y: 86.4, max: 60, fill: '#fff' })}</svg>`;
const demoPdf = (title: string) =>
  new Promise<Buffer>((resolve) => {
    const doc = new PDFDocument({ size: 'A4', margin: 72 });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c)).on('end', () => resolve(Buffer.concat(chunks)));
    doc.fontSize(26).text('DEMO DOCUMENT').moveDown().fontSize(14).text(`${title}. This is a placeholder for testing. It is not a licence or a certificate.`);
    doc.end();
  });
const upload = async (kind: Parameters<typeof saveDocument>[0], buffer: Buffer, originalname: string) => (await saveDocument(kind, { buffer, originalname }, email, true)).id;
const logoId = await upload('LOGO', await sharp(Buffer.from(logoSvg)).png().toBuffer(), 'demo-logo.png');
const photoId = await upload('PHARMACIST_PHOTO', await sharp(Buffer.from(photoSvg)).png().toBuffer(), 'demo-pharmacist.png');
const licenceDocId = await upload('DRUG_LICENCE', await demoPdf('Drug licence'), 'demo-drug-licence.pdf');
const registrationDocId = await upload('PHARMACIST_REGISTRATION', await demoPdf('Pharmacist registration'), 'demo-registration.pdf');

// ---------- One shaded demo photo per dosage form, reused across matching medicines ----------
const SHAPES: Record<string, string> = {
  Tablet: `<rect x="14" y="26" width="44" height="20" rx="3" fill="url(#m)"/>${[20, 28, 36, 44, 52].map((x) => `<line x1="${x}" y1="26" x2="${x}" y2="46" stroke="#fff" stroke-opacity=".55"/>`).join('')}${[20, 28, 36, 44, 52].map((x) => `<circle cx="${x - 4}" cy="36" r="3.4" fill="#fff"/>`).join('')}`,
  Capsule: `<g transform="rotate(-20 36 36)"><rect x="14" y="30" width="44" height="14" rx="7" fill="#e8543e"/><rect x="14" y="30" width="22" height="14" rx="7" fill="#fff"/></g>`,
  Syrup: `<path d="M28 14h16v8l6 6v34a4 4 0 0 1-4 4H26a4 4 0 0 1-4-4V28l6-6z" fill="url(#m)"/><rect x="28" y="12" width="16" height="6" rx="1.5" fill="#6b7280"/><rect x="25" y="46" width="22" height="12" fill="#fff" fill-opacity=".85"/>`,
  Suspension: `<path d="M28 14h16v8l6 6v34a4 4 0 0 1-4 4H26a4 4 0 0 1-4-4V28l6-6z" fill="url(#m)"/><rect x="28" y="12" width="16" height="6" rx="1.5" fill="#6b7280"/><rect x="25" y="46" width="22" height="12" fill="#fff" fill-opacity=".85"/>`,
  Injection: `<rect x="16" y="32" width="36" height="10" rx="2" fill="url(#m)"/><rect x="16" y="32" width="14" height="10" fill="#fff" fill-opacity=".8"/><rect x="52" y="34" width="12" height="2.4" fill="#9aa5b1"/><path d="M50 30l6 2-6 2z" fill="#9aa5b1"/>`,
  Inhaler: `<rect x="26" y="14" width="20" height="30" rx="5" fill="url(#m)"/><rect x="20" y="42" width="32" height="14" rx="4" fill="#4b5563"/><rect x="30" y="56" width="12" height="6" rx="2" fill="#9aa5b1"/>`,
  Drops: `<path d="M36 12l10 20a10 10 0 1 1-20 0z" fill="url(#m)"/><rect x="31" y="8" width="10" height="7" rx="1.5" fill="#6b7280"/>`,
  Cream: `<path d="M24 16h24l3 14-3 30a4 4 0 0 1-4 4H28a4 4 0 0 1-4-4l-3-30z" fill="url(#m)"/><rect x="22" y="12" width="28" height="8" rx="2" fill="#6b7280"/>`,
  Ointment: `<path d="M24 16h24l3 14-3 30a4 4 0 0 1-4 4H28a4 4 0 0 1-4-4l-3-30z" fill="url(#m)"/><rect x="22" y="12" width="28" height="8" rx="2" fill="#6b7280"/>`,
  Gel: `<path d="M24 16h24l3 14-3 30a4 4 0 0 1-4 4H28a4 4 0 0 1-4-4l-3-30z" fill="url(#m)"/><rect x="22" y="12" width="28" height="8" rx="2" fill="#6b7280"/>`,
  Powder: `<path d="M20 18h32l4 38a4 4 0 0 1-4 4H20a4 4 0 0 1-4-4z" fill="url(#m)"/><path d="M20 18h32l-2 10H22z" fill="#fff" fill-opacity=".8"/>`,
  Sachet: `<path d="M16 20h40l-3 34a4 4 0 0 1-4 4H23a4 4 0 0 1-4-4z" fill="url(#m)"/><line x1="16" y1="20" x2="56" y2="20" stroke="#6b7280" stroke-width="3" stroke-dasharray="3 2"/>`,
  Lozenge: `<ellipse cx="36" cy="36" rx="20" ry="13" fill="url(#m)"/><ellipse cx="36" cy="36" rx="20" ry="13" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="2"/>`,
  Other: `<rect x="18" y="18" width="36" height="36" rx="4" fill="url(#m)"/><path d="M36 26v20M26 36h20" stroke="#fff" stroke-width="3"/>`,
};
const medicinePhotoSvg = (dosageForm: string, hue: number) => `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="480" viewBox="0 0 72 72">
  <defs><linearGradient id="m" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="hsl(${hue} 55% 58%)"/><stop offset="1" stop-color="hsl(${hue} 55% 42%)"/></linearGradient></defs>
  <rect width="72" height="72" rx="6" fill="#eef2f5"/>
  ${SHAPES[dosageForm] ?? SHAPES.Other}
  <rect y="60" width="72" height="12" fill="#b42318"/>${textPath('DEMO PHOTO', { font: 'semibold', size: 7, cx: 36, y: 68.4, max: 64, fill: '#fff' })}
</svg>`;
const dosageFormPhoto: Record<string, string> = {};
let hue = 0;
for (const form of Object.keys(SHAPES)) {
  dosageFormPhoto[form] = await upload('MEDICINE_PHOTO', await sharp(Buffer.from(medicinePhotoSvg(form, (hue += 47) % 360))).png().toBuffer(), `demo-${form.toLowerCase()}.png`);
}

// ---------- Profile, licence, pharmacist, settings ----------
await db.pharmacyProfile.create({
  data: {
    isDemo: true,
    name: 'ABC Pharmacy',
    tagline: 'A demo retail pharmacy in Gomti Nagar, Lucknow.',
    about:
'This is demo text, to be replaced with your own. ABC Pharmacy is a retail pharmacy that keeps everyday medicines, long-term treatment for diabetes, blood pressure and thyroid, and first-aid supplies.\n\nA registered pharmacist is at the counter during duty hours to check prescriptions and answer questions about how to take a medicine.\n\nWe publish our stock on this website every week. We do not sell medicines online: please bring your prescription to the store.',
    ownerName: 'Demo Owner',
    addressLine1: 'Shop 14, Demo Market',
    addressLine2: 'Gomti Nagar',
    city: 'Lucknow',
    district: 'Lucknow',
    pincode: '226010',
    phone: '+91 00000 00000',
    whatsapp: '+91 00000 00000',
    email: 'contact@example.com',
    openingHours: Array.from({ length: 7 }, (_, d) => ({ day: d, closed: false, open: d === 0 ? '10:00' : '09:00', close: d === 0 ? '18:00' : '22:00' })),
    logoId,
  },
});
const premises = 'Shop 14, Demo Market, Gomti Nagar, Lucknow, Uttar Pradesh 226010';
await db.pharmacyLicence.create({
  data: {
    isDemo: true,
    numbers: [{ type: LICENCE_TYPES[0], number: 'DEMO/20/LKO/000123' }, { type: LICENCE_TYPES[1], number: 'DEMO/21/LKO/000124' }],
    licenceHolder: 'Demo Owner', premisesAddress: premises, issuingAuthority: 'Drug Licensing Authority, Lucknow (demo)',
    issueDate: day('2024-04-12'), validUntil: day('2029-04-11'), documentId: licenceDocId, showDocument: true,
  },
});
await db.pharmacist.create({
  data: { isDemo: true, fullName: 'Demo Pharmacist', registrationNumber: 'DEMO-UPPC-45678', qualification: 'B.Pharm', dutyHours: 'Monday to Saturday, 9 am to 6 pm', registrationValidTo: daysFromNow(420), isPublished: true, consentRecordedOn: daysFromNow(-30), photoId, registrationDocId },
});
await db.websiteSettings.create({
  data: {
    siteUrl: process.env.APP_ORIGIN || 'http://localhost:5173',
    heroHeading: 'Check your medicine before you visit',
    heroText: 'Search the stock we publish every week, then call us or come to the counter with your prescription.',
    metaDescription: 'Demo website: medicine stock, drug licence and registered pharmacist details for ABC Pharmacy, Lucknow.',
    privacyContactName: 'Demo Owner',
    privacyContactEmail: 'privacy@example.com',
    privacyUpdatedOn: daysFromNow(-30),
  },
});

// ---------- Medicines ----------
const M = ['Demo Remedies', 'Demo Lifesciences', 'Demo Healthcare', 'Demo Biotech', 'Demo Formulations'];
// brand | generic | composition | strength | form | pack | category | maker | Rx | status | quantity
const list = `
Febralin 650|Paracetamol|Paracetamol IP 650 mg|650 mg|Tablet|Strip of 15|Pain and fever|0|n|I|240
Febralin 500|Paracetamol|Paracetamol IP 500 mg|500 mg|Tablet|Strip of 10|Pain and fever|0|n|I|310
Febralin Kid|Paracetamol|Paracetamol IP 250 mg per 5 ml|250 mg/5 ml|Suspension|Bottle of 60 ml|Pain and fever|0|n|I|42
Ibrosan 400|Ibuprofen|Ibuprofen IP 400 mg|400 mg|Tablet|Strip of 10|Pain and fever|1|y|I|95
Ibrosan Plus|Ibuprofen and Paracetamol|Ibuprofen IP 400 mg, Paracetamol IP 325 mg|400 mg + 325 mg|Tablet|Strip of 15|Pain and fever|1|y|L|12
Dicloaid Gel|Diclofenac diethylamine|Diclofenac diethylamine BP 1.16% w/w|1.16%|Gel|Tube of 30 g|Pain and fever|2|n|I|36
Aceclomed SP|Aceclofenac, Paracetamol and Serratiopeptidase|Aceclofenac IP 100 mg, Paracetamol IP 325 mg, Serratiopeptidase IP 15 mg|100 mg + 325 mg + 15 mg|Tablet|Strip of 10|Pain and fever|2|y|O|0
Moxiheal 500|Amoxicillin|Amoxicillin trihydrate IP equivalent to amoxicillin 500 mg|500 mg|Capsule|Strip of 10|Antibiotics|3|y|I|130
Moxiheal Clav 625|Amoxicillin and Clavulanic acid|Amoxicillin IP 500 mg, Clavulanic acid IP 125 mg|625 mg|Tablet|Strip of 10|Antibiotics|3|y|I|88
Azisar 500|Azithromycin|Azithromycin IP 500 mg|500 mg|Tablet|Strip of 3|Antibiotics|1|y|L|9
Cefixa 200|Cefixime|Cefixime trihydrate IP equivalent to cefixime 200 mg|200 mg|Tablet|Strip of 10|Antibiotics|3|y|I|64
Doxygan 100|Doxycycline|Doxycycline hyclate IP equivalent to doxycycline 100 mg|100 mg|Capsule|Strip of 10|Antibiotics|4|y|O|0
Metrogan 400|Metronidazole|Metronidazole IP 400 mg|400 mg|Tablet|Strip of 15|Antibiotics|4|y|I|75
Glucomet 500|Metformin|Metformin hydrochloride IP 500 mg|500 mg|Tablet|Strip of 20|Diabetes|2|y|I|220
Glucomet SR 1000|Metformin|Metformin hydrochloride IP 1000 mg, sustained release|1000 mg|Tablet|Strip of 15|Diabetes|2|y|I|140
Glimesar M1|Glimepiride and Metformin|Glimepiride IP 1 mg, Metformin hydrochloride IP 500 mg|1 mg + 500 mg|Tablet|Strip of 15|Diabetes|1|y|I|104
Sitavin 100|Sitagliptin|Sitagliptin phosphate IP equivalent to sitagliptin 100 mg|100 mg|Tablet|Strip of 10|Diabetes|0|y|L|14
Insuheal 30/70|Biphasic human insulin|Insulin human IP 40 IU per ml, 30% soluble and 70% isophane|40 IU/ml|Injection|Vial of 10 ml|Diabetes|3|y|L|6
Glargiheal|Insulin glargine|Insulin glargine IP 100 IU per ml|100 IU/ml|Injection|Cartridge of 3 ml|Diabetes|3|y|O|0
Amlosar 5|Amlodipine|Amlodipine besylate IP equivalent to amlodipine 5 mg|5 mg|Tablet|Strip of 15|Heart and blood pressure|1|y|I|260
Telmigiri 40|Telmisartan|Telmisartan IP 40 mg|40 mg|Tablet|Strip of 15|Heart and blood pressure|2|y|I|198
Telmigiri H|Telmisartan and Hydrochlorothiazide|Telmisartan IP 40 mg, Hydrochlorothiazide IP 12.5 mg|40 mg + 12.5 mg|Tablet|Strip of 15|Heart and blood pressure|2|y|I|87
Atorvin 10|Atorvastatin|Atorvastatin calcium IP equivalent to atorvastatin 10 mg|10 mg|Tablet|Strip of 15|Heart and blood pressure|0|y|I|176
Rosugan 10|Rosuvastatin|Rosuvastatin calcium IP equivalent to rosuvastatin 10 mg|10 mg|Tablet|Strip of 10|Heart and blood pressure|4|y|L|18
Ecosafe 75|Aspirin|Aspirin IP 75 mg, gastro-resistant|75 mg|Tablet|Strip of 14|Heart and blood pressure|4|y|I|150
Metoheal XL 25|Metoprolol succinate|Metoprolol succinate IP 23.75 mg, extended release|25 mg|Tablet|Strip of 15|Heart and blood pressure|3|y|I|92
Clopivin 75|Clopidogrel|Clopidogrel bisulphate IP equivalent to clopidogrel 75 mg|75 mg|Tablet|Strip of 15|Heart and blood pressure|0|y|O|0
Pantosar 40|Pantoprazole|Pantoprazole sodium IP equivalent to pantoprazole 40 mg|40 mg|Tablet|Strip of 15|Stomach and digestion|1|y|I|205
Pantosar D|Pantoprazole and Domperidone|Pantoprazole IP 40 mg, Domperidone IP 30 mg, sustained release|40 mg + 30 mg|Capsule|Strip of 15|Stomach and digestion|1|y|I|118
Omegiri 20|Omeprazole|Omeprazole IP 20 mg|20 mg|Capsule|Strip of 20|Stomach and digestion|2|y|I|134
Oralyte ORS|Oral rehydration salts|WHO formula: sodium chloride, potassium chloride, sodium citrate, dextrose|21.8 g|Sachet|Sachet of 21.8 g|Stomach and digestion|4|n|I|320
Ondavin 4|Ondansetron|Ondansetron hydrochloride IP equivalent to ondansetron 4 mg|4 mg|Tablet|Strip of 10|Stomach and digestion|0|y|I|66
Lactoheal|Lactulose|Lactulose IP 10 g per 15 ml|10 g/15 ml|Syrup|Bottle of 200 ml|Stomach and digestion|3|n|L|5
Antagel Mint|Magaldrate and Simethicone|Magaldrate IP 400 mg, Simethicone IP 20 mg per 5 ml|400 mg + 20 mg/5 ml|Suspension|Bottle of 170 ml|Stomach and digestion|4|n|I|38
Cetrisar 10|Cetirizine|Cetirizine hydrochloride IP 10 mg|10 mg|Tablet|Strip of 10|Allergy and cold|1|n|I|280
Levogiri 5|Levocetirizine|Levocetirizine hydrochloride IP 5 mg|5 mg|Tablet|Strip of 10|Allergy and cold|2|n|I|162
Montevin LC|Montelukast and Levocetirizine|Montelukast IP 10 mg, Levocetirizine IP 5 mg|10 mg + 5 mg|Tablet|Strip of 10|Allergy and cold|0|y|I|119
Nasoclear|Oxymetazoline|Oxymetazoline hydrochloride IP 0.05% w/v|0.05%|Drops|Bottle of 10 ml|Allergy and cold|4|n|L|8
Cofrelief DX|Dextromethorphan and Chlorpheniramine|Dextromethorphan IP 10 mg, Chlorpheniramine IP 2 mg per 5 ml|10 mg + 2 mg/5 ml|Syrup|Bottle of 100 ml|Allergy and cold|3|y|I|47
Salbuheal|Salbutamol|Salbutamol IP 100 mcg per puff|100 mcg|Inhaler|200 doses|Asthma and breathing|3|y|I|23
Budevin 200|Budesonide|Budesonide IP 200 mcg per puff|200 mcg|Inhaler|200 doses|Asthma and breathing|0|y|O|0
Thyrosar 50|Levothyroxine|Levothyroxine sodium IP 50 mcg|50 mcg|Tablet|Bottle of 100|Thyroid|1|y|I|58
Thyrosar 100|Levothyroxine|Levothyroxine sodium IP 100 mcg|100 mcg|Tablet|Bottle of 100|Thyroid|1|y|I|41
Calciheal D3|Calcium carbonate and Vitamin D3|Calcium carbonate IP 1250 mg, Vitamin D3 IP 250 IU|500 mg + 250 IU|Tablet|Strip of 15|Vitamins and supplements|3|n|I|190
Ferrogan XT|Ferrous ascorbate and Folic acid|Ferrous ascorbate equivalent to iron 100 mg, Folic acid IP 1.5 mg|100 mg + 1.5 mg|Tablet|Strip of 15|Vitamins and supplements|4|n|I|126
Vitasol D3 60K|Cholecalciferol|Cholecalciferol IP 60,000 IU|60,000 IU|Capsule|Strip of 4|Vitamins and supplements|0|y|L|10
Clotrigiri|Clotrimazole|Clotrimazole IP 1% w/w|1%|Cream|Tube of 15 g|Skin and first aid|2|n|I|53
Povisafe|Povidone-iodine|Povidone-iodine IP 5% w/w|5%|Ointment|Tube of 20 g|Skin and first aid|4|n|I|71`
  .trim()
  .split('\n')
  .map((l) => l.split('|') as [string, string, string, string, string, string, string, string, string, string, string]);
const STATUS: Record<string, StockStatus> = { I: 'IN_STOCK', L: 'LIMITED', O: 'OUT_OF_STOCK' };
const lastPublish = new Date(now - 5 * DAY);
for (const [brandName, genericName, composition, strength, dosageForm, packSize, category, maker, rx, s, qty] of list) {
  await db.medicine.create({
    data: {
      isDemo: true, name: `${brandName} ${dosageForm}`, brandName, genericName, composition, strength, dosageForm, packSize, category,
      manufacturer: M[Number(maker)]!, prescriptionRequired: rx === 'y', photoId: dosageFormPhoto[dosageForm] ?? null,
      stock: { create: { status: STATUS[s!]!, quantity: Number(qty), updatedAt: new Date(lastPublish.getTime() - 2 * 3600_000) } },
    },
  });
}

// ---------- Four weekly disclosures, the last one five days ago ----------
const current = await loadDraft();
let previous: SnapshotItem[] = [];
const notes = ['First published stock list.', '', 'Insulin glargine is on back order.', ''];
for (let v = 1; v <= 4; v++) {
  const age = 4 - v;
  const publishedAt = new Date(lastPublish.getTime() - age * 7 * DAY);
  const items = (age === 3 ? current.slice(0, -4) : current).map((i, n): SnapshotItem => {
    const updatedAt = new Date(publishedAt.getTime() - 2 * 3600_000).toISOString();
    // Older versions differ a little, so the history shows real changes.
    if (age && (n + age * 5) % 11 === 0) return { ...i, status: i.status === 'IN_STOCK' ? 'LIMITED' : 'IN_STOCK', quantity: i.status === 'IN_STOCK' ? 7 : 60, updatedAt };
    return { ...i, updatedAt: age ? updatedAt : i.updatedAt };
  });
  const c = countStock(items);
  await db.stockDisclosure.create({
    data: {
      isDemo: true, version: v, publishedAt, publishedBy: `Demo Owner (${email})`, note: notes[v - 1], itemCount: c.total, inStockCount: c.inStock, limitedCount: c.limited, outOfStockCount: c.outOfStock,
      snapshot: items as unknown as Prisma.InputJsonValue, changes: diffStock(previous, items) as unknown as Prisma.InputJsonValue, checksum: checksum(items),
    },
  });
  await db.auditLog.create({ data: { createdAt: publishedAt, actor: email, action: 'published', entity: 'Weekly disclosure', entityId: String(v), summary: `Published DEMO version ${v}: ${c.total} medicines` } });
  previous = items;
}

// ---------- Hospital prices: stored, but the public page stays off for a retail store ----------
await db.hospitalPricing.createMany({
  data: [
    ['Demo Remedies', 'Febralin 650', 'Paracetamol', 'Strip of 15', 21.4, 29.5],
    ['Demo Biotech', 'Moxiheal Clav 625', 'Amoxicillin and Clavulanic acid', 'Strip of 10', 142.8, 196.0],
    ['Demo Lifesciences', 'Pantosar 40', 'Pantoprazole', 'Strip of 15', 88.25, 121.5],
    ['Demo Healthcare', 'Telmigiri 40', 'Telmisartan', 'Strip of 15', 74.1, 102.0],
    ['Demo Biotech', 'Insuheal 30/70', 'Biphasic human insulin', 'Vial of 10 ml', 118.0, 158.0],
  ].map(([manufacturer, brandName, genericName, packSize, ptr, ptc]) => ({ isDemo: true, manufacturer, brandName, genericName, packSize, ptr, ptc }) as Prisma.HospitalPricingCreateManyInput),
});

console.log(`Demo data loaded: ${list.length} medicines, 4 published versions. Sign in at /admin with the SEED_ADMIN_ values from .env.`);
await db.$disconnect();
