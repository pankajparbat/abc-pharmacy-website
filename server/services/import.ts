// Adds or updates many medicines from one Excel sheet. The stock export uses the same columns,
// so an owner can download the list, change it in Excel, and import it again.
import ExcelJS from 'exceljs';
import type { Request } from 'express';
import { DOSAGE_FORMS, medicineSchema, STOCK_LABEL, STOCK_STATUSES, stockConflict, type StockStatus } from '../../shared/schemas.ts';
import { db } from '../db.ts';
import { HttpError } from '../http.ts';
import { audit } from './audit.ts';

export const COLUMNS = [
  { key: 'name', header: 'Medicine name', width: 28 },
  { key: 'brandName', header: 'Brand name', width: 20 },
  { key: 'genericName', header: 'Generic name', width: 30 },
  { key: 'manufacturer', header: 'Manufacturer', width: 28 },
  { key: 'composition', header: 'Composition', width: 44 },
  { key: 'strength', header: 'Strength', width: 14 },
  { key: 'dosageForm', header: 'Dosage form', width: 14 },
  { key: 'packSize', header: 'Pack size', width: 18 },
  { key: 'category', header: 'Category', width: 20 },
  { key: 'prescriptionRequired', header: 'Prescription required', width: 20 },
  { key: 'status', header: 'Stock status', width: 16 },
  { key: 'quantity', header: 'Quantity', width: 10 },
] as const;
type Key = (typeof COLUMNS)[number]['key'];
export const DEMO_COLUMN = 'Record type';
export const DEMO_MARK = 'DEMO DATA';
const MAX_ROWS = 5000;

const STATUS = new Map<string, StockStatus>(STOCK_STATUSES.flatMap((s) => [[STOCK_LABEL[s].toLowerCase(), s], [STOCK_LABEL[s].toLowerCase().replace(' stock', ''), s]]));
STATUS.set('in', 'IN_STOCK').set('out', 'OUT_OF_STOCK');
const identity = (m: { brandName: string; strength: string; dosageForm: string; packSize: string; manufacturer: string }) =>
  [m.brandName, m.strength, m.dosageForm, m.packSize, m.manufacturer].map((v) => v.trim().toLowerCase()).join('|');

export async function medicineTemplate() {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Medicines', { views: [{ state: 'frozen', ySplit: 1 }] });
  ws.columns = COLUMNS.map((c) => ({ header: c.header, key: c.key, width: c.width }));
  ws.getRow(1).eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0B2545' } };
  });
  const list = (key: Key, values: readonly string[]) => {
    const letter = ws.getColumn(COLUMNS.findIndex((c) => c.key === key) + 1).letter;
    // @ts-expect-error exceljs supports ranges here but does not type them
    ws.dataValidations.add(`${letter}2:${letter}${MAX_ROWS + 1}`, { type: 'list', allowBlank: true, formulae: [`"${values.join(',')}"`], showErrorMessage: key !== 'dosageForm', error: `Choose ${values.join(' or ')}` });
  };
  list('dosageForm', DOSAGE_FORMS);
  list('prescriptionRequired', ['Yes', 'No']);
  list('status', STOCK_STATUSES.map((s) => STOCK_LABEL[s]));
  const help = wb.addWorksheet('How to fill this in');
  help.getColumn(1).width = 26;
  help.getColumn(2).width = 90;
  [
    ['Step', 'What to do'],
    ['1', 'Fill in the “Medicines” sheet, one medicine and pack size per row. Do not rename the headings.'],
    ['2', 'Strength and Quantity may be left empty. Every other column is needed.'],
    ['3', 'Prescription required: Yes or No.'],
    ['4', 'Stock status: In Stock, Limited Stock or Out of Stock. Quantity is the number of packs.'],
    ['5', 'Save the file, then choose it in Medicine Management, “Import from Excel”. You see a check before anything is saved.'],
    ['Example', 'Medicine name: Paracetamol 500 mg Tablet. Generic name: Paracetamol. Composition: Paracetamol IP 500 mg. Strength: 500 mg. Dosage form: Tablet. Pack size: Strip of 10. Category: Pain and fever.'],
  ].forEach((r, i) => {
    const row = help.addRow(r);
    row.alignment = { wrapText: true, vertical: 'top' };
    if (!i) row.font = { bold: true };
  });
  return Buffer.from(await wb.xlsx.writeBuffer());
}

type Entry = { row: number; medicine: ReturnType<typeof medicineSchema.parse>; status: StockStatus; quantity: number | null };
type Problem = { row: number; message: string };

async function read(file: Buffer) {
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(file as never);
  } catch {
    throw new HttpError(422, 'That file could not be read. Save it from Excel as .xlsx, then try again.');
  }
  // The export has a title above its headings, so look for them in the first rows of each sheet.
  for (const ws of wb.worksheets)
    for (let r = 1; r <= Math.min(10, ws.rowCount); r++) {
      const at = new Map<string, number>();
      ws.getRow(r).eachCell((cell, n) => at.set(cell.text.trim().toLowerCase(), n));
      if (!at.has('medicine name')) continue;
      const missing = COLUMNS.filter((c) => !at.has(c.header.toLowerCase()));
      if (missing.length) throw new HttpError(422, `These headings are missing: ${missing.map((c) => c.header).join(', ')}. Download the blank sheet and copy your list into it.`);
      return { ws, first: r + 1, at };
    }
  throw new HttpError(422, 'No “Medicine name” heading was found. Download the blank sheet and copy your list into it.');
}

export async function importMedicines(req: Request, file: Buffer, apply: boolean) {
  const { ws, first, at } = await read(file);
  const entries: Entry[] = [];
  const problems: Problem[] = [];
  const seen = new Map<string, number>();
  const known = new Map((await db.medicine.findMany({ select: { id: true, isDemo: true, brandName: true, strength: true, dosageForm: true, packSize: true, manufacturer: true } })).map((m) => [identity(m), m]));
  const demoColumn = at.get(DEMO_COLUMN.toLowerCase());

  for (let r = first; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    const get = (key: Key) => row.getCell(at.get(COLUMNS.find((c) => c.key === key)!.header.toLowerCase())!).text.trim();
    const v = Object.fromEntries(COLUMNS.map((c) => [c.key, get(c.key)])) as Record<Key, string>;
    if (!Object.values(v).some(Boolean)) continue;
    if (entries.length + problems.length >= MAX_ROWS) throw new HttpError(422, `Import at most ${MAX_ROWS} medicines at a time.`);
    const bad = (message: string) => void problems.push({ row: r, message });
    if (demoColumn && row.getCell(demoColumn).text.trim() === DEMO_MARK) { bad('This row is demo data. Delete it from the sheet.'); continue; }

    const prescription = v.prescriptionRequired.toLowerCase();
    const status = STATUS.get(v.status.toLowerCase());
    const quantity = v.quantity === '' ? null : Number(v.quantity.replaceAll(',', ''));
    const parsed = medicineSchema.safeParse({ ...v, prescriptionRequired: prescription === 'yes' });
    const wrong = [
      ...(parsed.success ? [] : parsed.error.issues.map((i) => i.message)),
      ...(['yes', 'no'].includes(prescription) ? [] : ['Write Yes or No under Prescription required']),
      ...(status ? [] : ['Write In Stock, Limited Stock or Out of Stock under Stock status']),
      ...(quantity === null || (Number.isInteger(quantity) && quantity >= 0 && quantity <= 1_000_000) ? [] : ['Quantity must be a whole number']),
    ];
    const conflict = status && !wrong.length ? stockConflict(status, quantity) : null;
    if (conflict) wrong.push(conflict);
    if (wrong.length || !parsed.success || !status) { bad(wrong.join('. ')); continue; }
    const key = identity(parsed.data);
    if (seen.has(key)) { bad(`Same medicine as row ${seen.get(key)}`); continue; }
    seen.set(key, r);
    if (known.get(key)?.isDemo) { bad('This matches a demo medicine. Remove the demo data first.'); continue; }
    entries.push({ row: r, medicine: parsed.data, status, quantity });
  }
  if (!entries.length && !problems.length) throw new HttpError(422, 'The sheet has no medicines in it.');

  const added = entries.filter((e) => !known.has(identity(e.medicine)));
  const updated = entries.filter((e) => known.has(identity(e.medicine)));
  const result = { added: added.length, updated: updated.length, problemCount: problems.length, problems: problems.slice(0, 50), applied: false };
  if (!apply) return result;
  if (problems.length) throw new HttpError(422, `Fix ${problems.length} ${problems.length === 1 ? 'row' : 'rows'} in the sheet first.`);

  const updatedAt = new Date();
  await db.$transaction(async (tx) => {
    const rows = await tx.medicine.createManyAndReturn({ data: added.map((e) => e.medicine), select: { id: true, brandName: true, strength: true, dosageForm: true, packSize: true, manufacturer: true } });
    const byKey = new Map(rows.map((m) => [identity(m), m.id]));
    await tx.medicineStock.createMany({ data: added.map((e) => ({ medicineId: byKey.get(identity(e.medicine))!, status: e.status, quantity: e.quantity, updatedAt })) });
    for (const e of updated) {
      const stock = { status: e.status, quantity: e.quantity, updatedAt };
      await tx.medicine.update({ where: { id: known.get(identity(e.medicine))!.id }, data: { ...e.medicine, isArchived: false, stock: { upsert: { create: stock, update: stock } } } });
    }
    await audit(req, { action: 'updated', entity: 'Medicine', summary: `Excel import: ${added.length} medicines added, ${updated.length} updated` }, tx);
  }, { timeout: 60_000 });
  return { ...result, applied: true };
}
