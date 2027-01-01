import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import ExcelJS from 'exceljs';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../server/app.ts';
import { hashPassword } from '../server/auth.ts';
import { db } from '../server/db.ts';
import { ensureBaseRows } from '../server/defaults.ts';
import { sendReminderIfDue } from '../server/services/reminders.ts';

const EMAIL = 'owner@example.test';
const PASSWORD = 'correct horse battery';
let server: Server;
let base: string;
let cookie = '';

type Options = { method?: string; body?: unknown; anonymous?: boolean; origin?: string | null };
async function call(path: string, { method = 'GET', body, anonymous, origin = base }: Options = {}) {
  const form = body instanceof FormData;
  const res = await fetch(`${base}${path}`, {
    method,
    headers: { ...(body && !form ? { 'content-type': 'application/json' } : {}), ...(origin ? { origin } : {}), ...(cookie && !anonymous ? { cookie } : {}) },
    body: form ? (body as FormData) : body ? JSON.stringify(body) : undefined,
  });
  const type = res.headers.get('content-type') ?? '';
  const raw = Buffer.from(await res.arrayBuffer());
  return { status: res.status, headers: res.headers, raw, json: type.includes('json') ? JSON.parse(raw.toString()) : null, text: () => raw.toString() };
}
const upload = (kind: string, bytes: Buffer, name: string) => {
  const form = new FormData();
  form.append('kind', kind);
  form.append('file', new Blob([new Uint8Array(bytes)]), name);
  return call('/api/admin/documents', { method: 'POST', body: form });
};
const medicine = (over = {}) => ({ name: 'Testamol 500 Tablet', brandName: 'Testamol', genericName: 'Paracetamol', manufacturer: 'Test Labs', composition: 'Paracetamol IP 500 mg', strength: '500 mg', dosageForm: 'Tablet', packSize: 'Strip of 10', category: 'Pain', ...over });
const publish = async (note = '') => {
  const { draftHash } = (await call('/api/admin/disclosures/preview')).json;
  return call('/api/admin/disclosures', { method: 'POST', body: { draftHash, note } });
};

beforeAll(async () => {
  const [{ name }] = await db.$queryRaw<[{ name: string }]>`SELECT current_database()::text AS name`;
  if (!name.endsWith('_test')) throw new Error(`Refusing to erase ${name}`);
  await db.$executeRawUnsafe(`TRUNCATE admin_sessions, admin_users, pharmacy_profile, pharmacy_licence, pharmacists, medicine_stock, medicines, stock_disclosure_history, hospital_pricing, uploaded_documents, audit_logs, website_settings RESTART IDENTITY CASCADE`);
  await db.adminUser.create({ data: { email: EMAIL, name: 'Owner', passwordHash: await hashPassword(PASSWORD) } });
  await ensureBaseRows('http://localhost:5173');
  server = createApp({ loginLimit: 1000, apiLimit: 100_000 }).listen(0);
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(async () => {
  server.close();
  await db.$disconnect();
});

describe('sign-in', () => {
  it('closes every admin route to visitors', async () => {
    for (const p of ['dashboard', 'profile', 'licence', 'launch', 'medicines/template.xlsx', 'pharmacists', 'documents', 'medicines', 'stock', 'disclosures', 'disclosures/preview', 'pricing', 'settings', 'activity', 'qr', 'qr/code.png', 'reports/stock.pdf'])
      expect((await call(`/api/admin/${p}`)).status, p).toBe(401);
    expect((await call('/api/admin/stock', { method: 'PUT', body: { items: [] } })).status).toBe(401);
  });
  it('refuses wrong passwords the same way for known and unknown emails', async () => {
    const a = await call('/api/auth/login', { method: 'POST', body: { email: EMAIL, password: 'wrong' } });
    const b = await call('/api/auth/login', { method: 'POST', body: { email: 'nobody@example.test', password: 'wrong' } });
    expect([a.status, b.status]).toEqual([401, 401]);
    expect(a.json).toEqual(b.json);
  });
  it('locks the account after ten failures, even for the right password', async () => {
    const other = 'lock@example.test';
    await db.adminUser.create({ data: { email: other, name: 'Lock', passwordHash: await hashPassword(PASSWORD) } });
    for (let i = 0; i < 10; i++) await call('/api/auth/login', { method: 'POST', body: { email: other, password: 'wrong' } });
    expect((await call('/api/auth/login', { method: 'POST', body: { email: other, password: PASSWORD } })).status).toBe(401);
    await db.adminUser.update({ where: { email: other }, data: { lockedUntil: new Date(0) } });
    expect((await call('/api/auth/login', { method: 'POST', body: { email: other, password: PASSWORD } })).status).toBe(200);
  });
  it('refuses requests from another website', async () => {
    for (const origin of ['https://evil.example', null, 'null'])
      expect((await call('/api/auth/login', { method: 'POST', origin, body: { email: EMAIL, password: PASSWORD } })).status).toBe(403);
  });
  it('signs in with an HTTP-only, same-site cookie, and stores only its hash', async () => {
    const res = await call('/api/auth/login', { method: 'POST', body: { email: EMAIL.toUpperCase(), password: PASSWORD } });
    expect(res.status).toBe(200);
    const set = res.headers.get('set-cookie')!;
    expect(set).toMatch(/HttpOnly/i);
    expect(set).toMatch(/SameSite=Strict/i);
    cookie = set.split(';')[0]!;
    expect(await db.adminSession.findUnique({ where: { tokenHash: cookie.split('=')[1]! } })).toBeNull();
    expect((await call('/api/auth/me')).json).toEqual({ name: 'Owner', email: EMAIL });
  });
  it('limits repeated attempts', async () => {
    const small = createApp({ loginLimit: 3 }).listen(0);
    const at = `http://127.0.0.1:${(small.address() as AddressInfo).port}`;
    const codes: number[] = [];
    for (let i = 0; i < 4; i++) codes.push((await fetch(`${at}/api/auth/login`, { method: 'POST', headers: { origin: at, 'content-type': 'application/json' }, body: JSON.stringify({ email: 'x@example.test', password: 'x' }) })).status);
    small.close();
    expect(codes).toEqual([401, 401, 401, 429]);
  });
});

describe('stock workflow', () => {
  let id: number;
  it('starts with nothing public and will not publish an empty list', async () => {
    expect((await call('/api/public/medicines', { anonymous: true })).json).toMatchObject({ total: 0, version: null });
    expect((await publish()).status).toBe(422);
  });
  it('adds a medicine, rejects incomplete ones and duplicates', async () => {
    const bad = await call('/api/admin/medicines', { method: 'POST', body: { name: '' } });
    expect(bad.status).toBe(422);
    expect(Object.keys(bad.json.fields)).toEqual(expect.arrayContaining(['name', 'brandName', 'manufacturer']));
    const ok = await call('/api/admin/medicines', { method: 'POST', body: { ...medicine(), status: 'IN_STOCK' } });
    expect(ok.status).toBe(201);
    id = ok.json.id;
    expect((await call('/api/admin/medicines', { method: 'POST', body: medicine() })).status).toBe(409);
  });
  it('keeps drafts off the website until they are published', async () => {
    expect((await call('/api/public/medicines')).json.total).toBe(0);
    expect((await publish('First')).json.version).toBe(1);
    const pub = (await call('/api/public/medicines', { anonymous: true })).json;
    expect(pub).toMatchObject({ total: 1, version: 1 });
    expect(pub.items[0]).toMatchObject({ name: 'Testamol 500 Tablet', status: 'IN_STOCK' });
    expect(pub.items[0]).not.toHaveProperty('quantity');
  });
  it('blocks publishing while an entry contradicts itself', async () => {
    await call('/api/admin/stock', { method: 'PUT', body: { items: [{ medicineId: id, status: 'IN_STOCK', quantity: 0 }] } });
    expect((await call('/api/admin/disclosures/preview')).json.problems).toHaveLength(1);
    expect((await publish()).status).toBe(422);
    expect((await call('/api/public/site')).json.disclosure.version).toBe(1);
  });
  it('refuses to publish anything other than what was previewed', async () => {
    const { draftHash } = (await call('/api/admin/disclosures/preview')).json;
    await call('/api/admin/stock', { method: 'PUT', body: { items: [{ medicineId: id, status: 'LIMITED', quantity: 4 }] } });
    expect((await call('/api/admin/disclosures', { method: 'POST', body: { draftHash } })).status).toBe(409);
  });
  it('records the changes and keeps the earlier version unchanged', async () => {
    expect((await publish()).json.version).toBe(2);
    const v2 = (await call('/api/admin/disclosures/2')).json;
    expect(v2.changes[0].fields).toContainEqual({ field: 'Stock', from: 'In Stock', to: 'Limited Stock' });
    expect((await call('/api/admin/disclosures/1')).json.snapshot[0].status).toBe('IN_STOCK');
    expect((await call('/api/public/medicines')).json.items[0].status).toBe('LIMITED');
  });
  it('lets one of two simultaneous publishes win, or numbers them in order', async () => {
    const { draftHash } = (await call('/api/admin/disclosures/preview')).json;
    const both = await Promise.all([1, 2].map(() => call('/api/admin/disclosures', { method: 'POST', body: { draftHash } })));
    expect(both.map((r) => r.status)).toEqual([201, 201]);
    expect(both.map((r) => r.json.version).sort()).toEqual([3, 4]);
  });
  it('makes history and the activity log impossible to edit in the database', async () => {
    await expect(db.stockDisclosure.updateMany({ data: { note: 'x' } })).rejects.toThrow(/append-only/);
    await expect(db.stockDisclosure.deleteMany()).rejects.toThrow(/append-only/);
    await expect(db.auditLog.deleteMany()).rejects.toThrow(/append-only/);
  });
  it('searches and filters', async () => {
    await call('/api/admin/medicines', { method: 'POST', body: { ...medicine({ name: 'Otheril Syrup', brandName: 'Otheril', genericName: 'Cetirizine', composition: 'Cetirizine', category: 'Allergy', manufacturer: 'Second Labs' }), status: 'OUT_OF_STOCK' } });
    await publish();
    const names = async (q: string) => (await call(`/api/public/medicines?${q}`)).json.items.map((i: { brandName: string }) => i.brandName);
    expect(await names('')).toEqual(['Otheril', 'Testamol']);
    expect(await names('q=cetiri')).toEqual(['Otheril']);
    expect(await names('q=testamol%20500')).toEqual(['Testamol']);
    expect(await names('status=OUT_OF_STOCK')).toEqual(['Otheril']);
    expect(await names('category=Pain')).toEqual(['Testamol']);
    expect(await names('manufacturer=Second%20Labs')).toEqual(['Otheril']);
    expect(await names('q=%25')).toEqual([]);
    expect((await call('/api/public/medicines?status=NOPE')).status).toBe(400);
    expect((await call('/api/public/medicines?page=-4&q[]=x')).status).toBe(200);
  });
  it('drops archived medicines at the next publish only', async () => {
    await call(`/api/admin/medicines/${id}/archive`, { method: 'POST' });
    expect((await call('/api/public/medicines')).json.total).toBe(2);
    await publish();
    expect((await call('/api/public/medicines')).json.total).toBe(1);
    expect((await call(`/api/public/medicines/${id}`)).status).toBe(404);
    await call(`/api/admin/medicines/${id}/restore`, { method: 'POST' });
    await publish();
  });
  it('shows quantities only when the owner chooses to', async () => {
    await db.websiteSettings.update({ where: { id: 1 }, data: { showQuantities: true } });
    expect((await call(`/api/public/medicines/${id}`)).json.quantity).toBe(4);
    await db.websiteSettings.update({ where: { id: 1 }, data: { showQuantities: false } });
  });
});

describe('documents, licences and pharmacists', () => {
  const pdf = Buffer.from('%PDF-1.4\n%test\n');
  let licenceDoc: string;
  let photo: string;
  it('checks what a file really is', async () => {
    expect((await upload('DRUG_LICENCE', Buffer.from('<script>alert(1)</script>'), 'licence.pdf')).status).toBe(422);
    expect((await upload('LOGO', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'), 'logo.png')).status).toBe(422);
    expect((await upload('NOPE', pdf, 'a.pdf')).status).toBe(422);
    expect((await upload('DRUG_LICENCE', Buffer.concat([pdf, Buffer.alloc(10 * 1024 * 1024)]), 'big.pdf')).status).toBe(413);
    const ok = await upload('DRUG_LICENCE', pdf, 'लाइसेंस.pdf');
    expect(ok.json.originalName).toBe('लाइसेंस.pdf');
    licenceDoc = ok.json.id;
  });
  it('strips camera data from photographs', async () => {
    const withExif = await sharp({ create: { width: 40, height: 50, channels: 3, background: '#abc' } }).withExif({ IFD0: { Copyright: 'SECRET-PLACE' } }).jpeg().toBuffer();
    expect(withExif.includes('SECRET-PLACE')).toBe(true);
    photo = (await upload('PHARMACIST_PHOTO', withExif, 'me.jpg')).json.id;
    const stored = await call(`/api/admin/documents/${photo}/file`);
    expect(stored.raw.includes('SECRET-PLACE')).toBe(false);
    expect((await sharp(stored.raw).metadata()).exif).toBeUndefined();
  });
  it('keeps a licence copy private until the owner shows it, and private again after', async () => {
    const licence = { numbers: [{ type: 'Form 20', number: 'T/20/1' }, { type: 'Form 21', number: 'T/21/2' }], licenceHolder: 'H', premisesAddress: 'P', documentId: licenceDoc };
    const save = (over = {}) => call('/api/admin/licence', { method: 'PUT', body: { ...licence, ...over } });
    expect((await save({ numbers: [] })).json.fields).toHaveProperty('numbers');
    expect((await save()).status).toBe(200);
    const open = () => call(`/api/public/files/${licenceDoc}`, { anonymous: true });
    expect((await open()).status).toBe(404);
    expect((await call('/api/public/licence')).json).toMatchObject({ documentUrl: null, isDemo: false, numbers: licence.numbers });
    await save({ showDocument: true });
    const shown = await open();
    expect(shown.status).toBe(200);
    expect(shown.headers.get('cache-control')).toBe('no-store');
    expect(shown.headers.get('content-security-policy')).toContain('sandbox');
    await save({ showDocument: true, isPublished: false });
    expect((await open()).status).toBe(404);
    expect((await call('/api/public/licence')).json).toBeNull();
    // Saving again changes the one record; there is never a second.
    await save();
    expect(await db.pharmacyLicence.count()).toBe(1);
    await expect(db.pharmacyLicence.create({ data: { id: 2, numbers: licence.numbers, licenceHolder: 'H', premisesAddress: 'P' } })).rejects.toThrow();
  });
  it('never exposes pharmacist certificates, and shows validity only once checked', async () => {
    const cert = (await upload('PHARMACIST_REGISTRATION', pdf, 'cert.pdf')).json.id;
    const person = { fullName: 'Test Person', registrationNumber: 'R1', council: 'UP', qualification: 'B.Pharm', registrationValidTo: '2030-01-01', isPublished: true, consentRecordedOn: '2026-01-01', photoId: photo, registrationDocId: cert };
    expect((await call('/api/admin/pharmacists', { method: 'POST', body: { ...person, consentRecordedOn: '' } })).json.fields).toHaveProperty('consentRecordedOn');
    const { id } = (await call('/api/admin/pharmacists', { method: 'POST', body: person })).json;
    const [pub] = (await call('/api/public/pharmacists', { anonymous: true })).json;
    expect(pub.registrationValidTo).toBeNull();
    expect(JSON.stringify(pub)).not.toContain(cert);
    expect((await call(`/api/public/files/${cert}`)).status).toBe(404);
    expect((await call(pub.photoUrl, { anonymous: true })).status).toBe(200);

    const checked = { ...person, verification: 'INDEPENDENTLY_CHECKED', verificationSource: 'Council register', verificationReference: 'https://example.org/r1', verifiedOn: '2026-12-01' };
    expect((await call(`/api/admin/pharmacists/${id}`, { method: 'PUT', body: checked })).status).toBe(200);
    expect((await call('/api/public/pharmacists')).json[0]).toMatchObject({ registrationValidTo: '2030-01-01', verification: { status: 'INDEPENDENTLY_CHECKED', checkedOn: '2026-12-01' } });
    const stale = await call(`/api/admin/pharmacists/${id}`, { method: 'PUT', body: { ...checked, registrationNumber: 'R2' } });
    expect(stale.json.fields).toHaveProperty('verifiedOn');

    await call(`/api/admin/pharmacists/${id}`, { method: 'PUT', body: { ...person, isPublished: false } });
    expect((await call(`/api/public/files/${photo}`)).status).toBe(404);
  });
  it('will not attach the wrong kind of file, or delete one in use', async () => {
    const wrong = await call('/api/admin/licence', { method: 'PUT', body: { numbers: [{ type: 'F', number: 'T/2' }], licenceHolder: 'H', premisesAddress: 'P', documentId: photo } });
    expect(wrong.json.fields).toHaveProperty('documentId');
    expect((await call(`/api/admin/documents/${licenceDoc}`, { method: 'DELETE' })).status).toBe(409);
    const spare = (await upload('DRUG_LICENCE', pdf, 'old.pdf')).json.id;
    expect((await call(`/api/admin/documents/${spare}`, { method: 'DELETE' })).status).toBe(204);
    expect((await call(`/api/admin/documents/${spare}/file`)).status).toBe(404);
  });
});

describe('hospital pricing', () => {
  it('is off for a retail pharmacy until turned on, and leaks nothing while off', async () => {
    const price = { manufacturer: 'M', brandName: 'B', genericName: 'G', packSize: '10', ptr: '10.50', ptc: '14' };
    expect((await call('/api/admin/pricing', { method: 'POST', body: price })).status).toBe(201);
    expect((await call('/api/admin/pricing', { method: 'POST', body: { ...price, brandName: 'C', ptr: '-1', ptc: '1.234' } })).json.fields).toEqual({ ptr: expect.any(String), ptc: expect.any(String) });
    expect((await call('/api/public/pricing')).json).toMatchObject({ enabled: false, items: [] });
    await call('/api/admin/pricing/enabled', { method: 'PUT', body: { enabled: true } });
    expect((await call('/api/public/pricing')).json.items[0]).toMatchObject({ ptr: '10.50', ptc: '14.00' });
  });
});

describe('profile, settings, reports and QR', () => {
  it('saves the profile and shows it to visitors', async () => {
    const { updatedAt: _u, id: _i, ...profile } = (await call('/api/admin/profile')).json;
    const bad = await call('/api/admin/profile', { method: 'PUT', body: { ...profile, hospitalName: '', pincode: '12', openingHours: profile.openingHours.map((h: object) => ({ ...h, open: '22:00' })) } });
    expect(bad.json.fields).toMatchObject({ pincode: expect.any(String), 'openingHours.0': expect.any(String) });
    expect((await call('/api/admin/profile', { method: 'PUT', body: { ...profile, isDemo: true, hospitalName: '', name: 'आरोग्य Test Store' } })).status).toBe(200);
    expect((await call('/api/public/site')).json.name).toBe('आरोग्य Test Store');
  });
  it('creates every report and QR file', async () => {
    const files = ['reports/profile.pdf', 'reports/licence.pdf', 'reports/pharmacists.pdf', 'reports/stock.pdf', 'reports/stock.pdf?version=1', 'reports/history.pdf', 'reports/pricing.pdf', 'qr/card.pdf', 'qr/poster.pdf', 'qr/code.png'];
    const done = await Promise.all(files.map((f) => call(`/api/admin/${f}`)));
    done.forEach((r, i) => {
      expect(r.status, files[i]).toBe(200);
      expect(r.raw.subarray(0, 4).toString('latin1'), files[i]).toBe(files[i]!.includes('.png') ? '\x89PNG' : '%PDF');
    });
    expect((await call('/api/admin/reports/stock.pdf?version=999')).status).toBe(404);
    expect((await call('/api/admin/reports/constructor')).status).toBe(404);
  });
  it('exports a readable Excel file, with text that looks like a formula kept as text', async () => {
    await call('/api/admin/medicines', { method: 'POST', body: { ...medicine({ name: '=1+1', brandName: '=cmd' }), status: 'IN_STOCK' } });
    await publish();
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load((await call('/api/admin/reports/stock.xlsx')).raw as never);
    const ws = wb.worksheets[0]!;
    expect(ws.getRow(4).getCell(1).value).toBe('Medicine name');
    expect(ws.getRow(5).getCell(1).value).toBe('=1+1');
    expect(ws.getRow(5).getCell(1).type).toBe(ExcelJS.ValueType.String);
    expect((await call('/api/admin/reports/history.xlsx')).status).toBe(200);
  });
  it('points the QR code at the configured address', async () => {
    const { emailConfigured: _e, id: _i, updatedAt: _u, lastReminderAt: _l, ...settings } = (await call('/api/admin/settings')).json;
    const body = { ...settings, privacyUpdatedOn: '2026-12-01', siteUrl: 'https://www.example.in/', reminderEmail: 'owner@example.test' };
    expect((await call('/api/admin/settings', { method: 'PUT', body })).status).toBe(200);
    expect((await call('/api/admin/qr')).json).toEqual({ url: 'https://www.example.in/medicines', localOnly: false });
  });
  it('records who did what', async () => {
    const { items } = (await call('/api/admin/activity?entity=Website%20settings')).json;
    expect(items[0]).toMatchObject({ actor: EMAIL, action: 'updated', changes: { siteUrl: { to: 'https://www.example.in' } } });
    expect(JSON.stringify((await call('/api/admin/activity')).json)).not.toContain(PASSWORD);
  });
});

describe('reminder emails', () => {
  it('sends one a day once due, and tries again if sending fails', async () => {
    const sent: { to: string; subject: string; text: string }[] = [];
    const send = async (m: (typeof sent)[number]) => void sent.push(m);
    const later = (days: number) => new Date(Date.now() + days * 24 * 3600_000);
    expect(await sendReminderIfDue(send, later(1))).toBe(false);
    await expect(sendReminderIfDue(async () => { throw new Error('offline'); }, later(9))).rejects.toThrow('offline');
    expect(await sendReminderIfDue(send, later(9))).toBe(true);
    expect(await sendReminderIfDue(send, later(9.5))).toBe(false);
    expect(await sendReminderIfDue(send, later(10.1))).toBe(true);
    expect(sent[0]).toMatchObject({ to: 'owner@example.test', subject: expect.stringContaining('overdue') });
    expect(sent[0]!.text).toContain('https://www.example.in/admin/disclosure');
  });
});

describe('demo data and going live', () => {
  const launch = async () => (await call('/api/admin/launch')).json;
  const goLive = (live = true) => call('/api/admin/launch', { method: 'POST', body: { live } });
  const missing = async () => (await launch()).checks.filter((c: { required: boolean; done: boolean }) => c.required && !c.done).map((c: { id: string }) => c.id);
  const demo = { genericName: 'G', manufacturer: 'Demo Labs', composition: 'C', dosageForm: 'Tablet', packSize: '10', category: 'Pain', isDemo: true };

  it('labels demo records on the public pages and in the published version', async () => {
    await db.medicine.create({ data: { ...demo, name: 'Demomol', brandName: 'Demomol', stock: { create: { status: 'IN_STOCK' } } } });
    await db.pharmacist.create({ data: { isDemo: true, fullName: 'Demo Person', registrationNumber: 'DEMO-1', qualification: 'B.Pharm', isPublished: true, consentRecordedOn: new Date() } });
    await db.hospitalPricing.create({ data: { isDemo: true, manufacturer: 'Demo Labs', brandName: 'Demomol', genericName: 'G', ptr: 1, ptc: 2 } });
    const { json } = await publish();
    expect(json.isDemo).toBe(true);
    const items = (await call('/api/public/medicines?q=demomol')).json.items;
    expect(items).toMatchObject([{ name: 'Demomol', isDemo: true }]);
    expect((await call('/api/public/pharmacists')).json.map((p: { isDemo: boolean }) => p.isDemo)).toEqual([true]);
    expect((await call('/api/public/pricing')).json.items.map((p: { isDemo: boolean }) => p.isDemo).sort()).toEqual([false, true]);
    expect((await call('/api/public/site')).json.notice).toBe('demo');
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load((await call('/api/admin/reports/stock.xlsx')).raw as never);
    expect(wb.worksheets[0]!.getRow(2).getCell(1).text).toContain('DEMO DATA');
    expect(wb.worksheets[0]!.getRow(4).getCell(14).text).toBe('Record type');
  });
  it('gives no way to create demo records, or to pass one off as real', async () => {
    const made = await call('/api/admin/medicines', { method: 'POST', body: { ...medicine({ brandName: 'Realol' }), isDemo: true } });
    expect(made.json.isDemo).toBe(false);
    const row = (await db.medicine.findFirst({ where: { isDemo: true } }))!;
    expect((await call(`/api/admin/medicines/${row.id}`, { method: 'PUT', body: { ...medicine({ brandName: 'Changed' }), isDemo: false } })).json.isDemo).toBe(true);
    const person = (await db.pharmacist.findFirst({ where: { isDemo: true } }))!;
    const body = { fullName: 'Real Person', registrationNumber: 'DEMO-1', council: 'UP', qualification: 'B.Pharm', isDemo: false };
    const refused = await call(`/api/admin/pharmacists/${person.id}`, { method: 'PUT', body });
    expect(refused.status).toBe(422);
    expect(refused.json.fields).toEqual({ registrationNumber: expect.stringContaining('demo') });
    expect((await call(`/api/admin/pharmacists/${person.id}`, { method: 'PUT', body: { ...body, isDemo: true } })).json.isDemo).toBe(true);
    const file = (await upload('PHARMACIST_PHOTO', await sharp({ create: { width: 40, height: 50, channels: 3, background: '#abc' } }).png().toBuffer(), 'x.png')).json.id;
    await db.uploadedDocument.update({ where: { id: file }, data: { isDemo: true } });
    expect((await call(`/api/admin/pharmacists/${person.id}`, { method: 'PUT', body: { ...body, registrationNumber: 'R77', photoId: file } })).json.fields).toEqual({ photoId: expect.stringContaining('demo file') });
  });
  it('refuses to go live, by any route, while something is missing', async () => {
    expect(await missing()).toEqual(expect.arrayContaining(['profile', 'pharmacist', 'stock', 'prices', 'order', 'confirmation']));
    expect((await goLive()).status).toBe(409);
    const { emailConfigured: _e, ...settings } = (await call('/api/admin/settings')).json;
    await call('/api/admin/settings', { method: 'PUT', body: { ...settings, privacyUpdatedOn: '2026-12-01', demoMode: false } });
    expect((await launch()).live).toBe(false);
    await expect(db.websiteSettings.update({ where: { id: 1 }, data: { demoMode: false } })).rejects.toThrow();
  });
  it('removes demo data and nothing else', async () => {
    const real = await db.medicine.count({ where: { isDemo: false } });
    const { json } = await call('/api/admin/demo-data', { method: 'DELETE' });
    expect(json.demo).toEqual({ profile: true, licence: false, pharmacists: 0, medicines: 0, prices: 0 });
    expect(await db.medicine.count()).toBe(real);
    // The demo version stays in the history, but visitors no longer see it.
    expect((await call('/api/public/medicines')).json.total).toBe(0);
    const next = (await call('/api/admin/disclosures/preview')).json;
    expect(next.nextVersion).toBe((await db.stockDisclosure.count()) + 1);
    expect(next.changes.every((c: { type: string }) => c.type === 'added')).toBe(true);
    expect((await publish()).json.isDemo).toBe(false);
  });
  it('keeps the record of the order whole', async () => {
    const save = (body: object) => call('/api/admin/launch/record', { method: 'PUT', body });
    expect(Object.keys((await save({ orderReference: '838' })).json.fields)).toEqual(['orderSource', 'orderCheckedOn']);
    expect((await save({ orderReference: '838', orderSource: 'DI', orderCheckedOn: '2999-01-01' })).json.fields).toHaveProperty('orderCheckedOn');
    expect((await save({ orderReference: '838', orderSource: 'DI', orderCheckedOn: '2026-12-01' })).status).toBe(200);
    expect(await missing()).not.toContain('order');
    expect((await save({ orderReference: '838', orderSource: 'DI', orderCheckedOn: '2026-12-01', confirmedBy: 'Officer', confirmationReference: 'L1', confirmedOn: '2026-12-02' })).status).toBe(200);
  });
  it('goes live once everything is real, and then drops every warning', async () => {
    const { updatedAt: _u, id: _i, ...profile } = (await call('/api/admin/profile')).json;
    const still = await call('/api/admin/profile', { method: 'PUT', body: { ...profile, hospitalName: '', isDemo: false } });
    expect(Object.keys(still.json.fields)).toEqual(expect.arrayContaining(['addressLine1', 'city', 'phone', 'email']));
    const real = { ...profile, hospitalName: '', isDemo: false, addressLine1: '1 Station Road', city: 'Lucknow', district: 'Lucknow', phone: '+91 522 4000000', email: 'shop@pharmacy.test', logoId: null };
    expect((await call('/api/admin/profile', { method: 'PUT', body: real })).json.isDemo).toBe(false);
    const photo = (await upload('PHARMACIST_PHOTO', await sharp({ create: { width: 40, height: 50, channels: 3, background: '#abc' } }).png().toBuffer(), 'p.png')).json.id;
    await call('/api/admin/pharmacists', { method: 'POST', body: { fullName: 'Real Person', registrationNumber: 'R9', council: 'UP', qualification: 'B.Pharm', isPublished: true, consentRecordedOn: '2026-12-01', photoId: photo } });
    await call('/api/admin/licence', { method: 'PUT', body: { numbers: [{ type: 'Form 20', number: 'UP/20/9' }], licenceHolder: 'H', premisesAddress: 'P' } });
    const { emailConfigured: _e, ...settings } = (await call('/api/admin/settings')).json;
    await call('/api/admin/settings', { method: 'PUT', body: { ...settings, privacyUpdatedOn: '2026-12-01', privacyContactEmail: 'privacy@pharmacy.test' } });
    expect(await missing()).toEqual([]);
    expect((await call('/api/public/site')).json.notice).toBe('preview');
    expect((await call('/robots.txt')).text()).toContain('Disallow: /\n');
    expect((await goLive()).json.live).toBe(true);
    expect((await call('/api/public/site')).json).toMatchObject({ notice: null, isDemo: false });
    expect((await call('/robots.txt')).text()).toContain('Sitemap: https://www.example.in/sitemap.xml');
    expect((await call('/api/admin/launch/record', { method: 'PUT', body: {} })).status).toBe(409);
  });
  it('never shows or publishes demo records on a live website', async () => {
    const row = await db.medicine.create({ data: { ...demo, name: 'Sneaky', brandName: 'Sneaky', stock: { create: { status: 'IN_STOCK' } } } });
    const person = await db.pharmacist.create({ data: { isDemo: true, fullName: 'Sneaky', registrationNumber: 'S', qualification: 'Q', isPublished: true, consentRecordedOn: new Date() } });
    expect((await publish()).status).toBe(422);
    expect(JSON.stringify([(await call('/api/public/medicines')).json, (await call('/api/public/pharmacists')).json])).not.toContain('Sneaky');
    await db.medicine.delete({ where: { id: row.id } });
    await db.pharmacist.delete({ where: { id: person.id } });
    expect((await goLive(false)).json.live).toBe(false);
  });
});

describe('Excel import', () => {
  const sheet = async (rows: (string | number)[][], edit?: (ws: ExcelJS.Worksheet) => void) => {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load((await call('/api/admin/medicines/template.xlsx')).raw as never);
    rows.forEach((r, i) => { wb.worksheets[0]!.getRow(i + 2).values = r; });
    edit?.(wb.worksheets[0]!);
    return Buffer.from(await wb.xlsx.writeBuffer());
  };
  const send = (file: Buffer, apply = false) => {
    const form = new FormData();
    form.append('apply', apply ? '1' : '0');
    form.append('file', new Blob([new Uint8Array(file)]), 'list.xlsx');
    return call('/api/admin/medicines/import', { method: 'POST', body: form });
  };
  const good = (brand: string, status = 'In Stock', quantity: string | number = 5) => [`${brand} Tablet`, brand, 'Generic', 'Maker', 'Generic IP 1 mg', '1 mg', 'Tablet', 'Strip of 10', 'Pain', 'Yes', status, quantity];

  it('names the row and the reason, and saves nothing, when a row is wrong', async () => {
    const before = await db.medicine.count();
    const file = await sheet([good('Aa'), good('Bb', 'Plenty'), good('Cc', 'In Stock', 0), good('Dd', 'In Stock', 'many'), good('aa'), ['Only a name']]);
    const { json } = await send(file);
    expect(json.problems.map((p: { row: number }) => p.row)).toEqual([3, 4, 5, 6, 7]);
    expect(json.problems[3].message).toBe('Same medicine as row 2');
    expect((await send(file, true)).status).toBe(422);
    expect(await db.medicine.count()).toBe(before);
  });
  it('adds new medicines, updates known ones, and accepts its own export back', async () => {
    const before = await db.medicine.count();
    expect((await send(await sheet([good('Aa'), good('Bb', 'out of stock', '')]))).json).toMatchObject({ added: 2, updated: 0, applied: false });
    expect(await db.medicine.count()).toBe(before);
    expect((await send(await sheet([good('Aa'), good('Bb', 'out of stock', '')]), true)).json).toMatchObject({ added: 2, applied: true });
    expect((await send(await sheet([good('Aa', 'Limited Stock', 2)]), true)).json).toMatchObject({ added: 0, updated: 1 });
    expect(await db.medicineStock.findFirst({ where: { medicine: { brandName: 'Aa' } } })).toMatchObject({ status: 'LIMITED', quantity: 2 });
    await publish();
    const { json } = await send((await call('/api/admin/reports/stock.xlsx')).raw);
    expect(json).toMatchObject({ added: 0, updated: before + 2, problemCount: 0 });
  });
  it('refuses other files, missing headings and exported demo rows', async () => {
    expect((await send(Buffer.from('not excel'))).status).toBe(422);
    expect((await send(await sheet([], (ws) => { ws.getCell('B1').value = 'Marka'; }))).json.error).toContain('Brand name');
    expect((await send(await sheet([]))).status).toBe(422);
    const demo = await sheet([[...good('Zz'), 'DEMO DATA']], (ws) => { ws.getCell('M1').value = 'Record type'; });
    expect((await send(demo)).json.problems[0].message).toContain('demo data');
  });
});

describe('leaving', () => {
  it('changes the password, signing out other devices only', async () => {
    const other = (await call('/api/auth/login', { method: 'POST', body: { email: EMAIL, password: PASSWORD } })).headers.get('set-cookie')!.split(';')[0]!;
    expect((await call('/api/auth/password', { method: 'POST', body: { currentPassword: 'nope', newPassword: 'another long password' } })).json.fields).toHaveProperty('currentPassword');
    expect((await call('/api/auth/password', { method: 'POST', body: { currentPassword: PASSWORD, newPassword: 'another long password' } })).status).toBe(204);
    expect((await call('/api/auth/me')).status).toBe(200);
    expect((await fetch(`${base}/api/auth/me`, { headers: { cookie: other } })).status).toBe(401);
  });
  it('ends idle sessions, and ends this one on sign-out', async () => {
    await db.adminSession.updateMany({ data: { lastSeenAt: new Date(Date.now() - 13 * 3600_000) } });
    expect((await call('/api/auth/me')).status).toBe(401);
    await db.adminSession.updateMany({ data: { lastSeenAt: new Date() } });
    expect((await call('/api/auth/logout', { method: 'POST' })).status).toBe(204);
    expect((await call('/api/auth/me')).status).toBe(401);
  });
});
