import { createHash } from 'node:crypto';
import type { Request } from 'express';
import type { Prisma } from '../../generated/prisma/client.ts';
import { STOCK_LABEL, stockConflict } from '../../shared/schemas.ts';
import type { Counts, DisclosureTiming, SnapshotItem, StockChange } from '../../shared/types.ts';
import { db, type Tx } from '../db.ts';
import { HttpError } from '../http.ts';
import { audit } from './audit.ts';

const FIELDS = {
  name: 'Medicine name',
  brandName: 'Brand name',
  genericName: 'Generic name',
  manufacturer: 'Manufacturer',
  composition: 'Composition',
  strength: 'Strength',
  dosageForm: 'Dosage form',
  packSize: 'Pack size',
  category: 'Category',
  prescriptionRequired: 'Prescription',
  photoId: 'Photo',
  status: 'Stock',
  quantity: 'Quantity',
} as const;
type Field = keyof typeof FIELDS;

/** The stock as it would be published now. */
export async function loadDraft(tx: Tx = db): Promise<SnapshotItem[]> {
  const rows = await tx.medicine.findMany({
    where: { isArchived: false },
    include: { stock: true },
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
  });
  return rows.map((m) => ({
    id: m.id,
    name: m.name,
    brandName: m.brandName,
    genericName: m.genericName,
    manufacturer: m.manufacturer,
    composition: m.composition,
    strength: m.strength,
    dosageForm: m.dosageForm,
    packSize: m.packSize,
    category: m.category,
    prescriptionRequired: m.prescriptionRequired,
    status: m.stock?.status ?? 'OUT_OF_STOCK',
    quantity: m.stock?.quantity ?? null,
    photoId: m.photoId,
    updatedAt: (m.stock?.updatedAt ?? m.updatedAt).toISOString(),
    isDemo: m.isDemo,
  }));
}

/** Independent of key order, so a snapshot read back from the database gives the same checksum. */
export const checksum = (items: SnapshotItem[]) =>
  createHash('sha256')
    .update(JSON.stringify(items.map((i) => [i.id, ...(Object.keys(FIELDS) as Field[]).map((f) => i[f]), i.updatedAt, !!i.isDemo])))
    .digest('hex');

export function countStock(items: { status: SnapshotItem['status'] }[]): Counts {
  const n = (s: SnapshotItem['status']) => items.filter((i) => i.status === s).length;
  return { total: items.length, inStock: n('IN_STOCK'), limited: n('LIMITED'), outOfStock: n('OUT_OF_STOCK') };
}

export const itemLabel = (i: Pick<SnapshotItem, 'name' | 'packSize'>) => `${i.name} (${i.packSize})`;

const show = (field: Field, item: SnapshotItem) => {
  if (field === 'status') return STOCK_LABEL[item.status];
  if (field === 'prescriptionRequired') return item.prescriptionRequired ? 'Required' : 'Not required';
  if (field === 'photoId') return item.photoId ? 'Has a photo' : 'No photo';
  return String(item[field] ?? 'not given') || 'not given';
};

export function diffStock(before: SnapshotItem[], after: SnapshotItem[]): StockChange[] {
  const old = new Map(before.map((i) => [i.id, i]));
  const changes: StockChange[] = [];
  for (const item of after) {
    const prev = old.get(item.id);
    old.delete(item.id);
    if (!prev) {
      changes.push({ type: 'added', id: item.id, label: itemLabel(item), status: item.status, fields: [] });
      continue;
    }
    const fields = (Object.keys(FIELDS) as Field[])
      .filter((f) => prev[f] !== item[f])
      .map((f) => ({ field: FIELDS[f], from: show(f, prev), to: show(f, item) }));
    if (fields.length) changes.push({ type: 'changed', id: item.id, label: itemLabel(item), status: item.status, fields });
  }
  for (const item of old.values()) changes.push({ type: 'removed', id: item.id, label: itemLabel(item), fields: [] });
  return changes;
}

export type Problem = { medicineId: number | null; label: string; message: string };
export function validateDraft(items: SnapshotItem[]): Problem[] {
  if (!items.length) return [{ medicineId: null, label: 'Medicines', message: 'Add at least one medicine before publishing' }];
  return items.flatMap((i) => {
    const message = stockConflict(i.status, i.quantity);
    return message ? [{ medicineId: i.id, label: itemLabel(i), message }] : [];
  });
}

const newest = (tx: Tx) => tx.stockDisclosure.findFirst({ orderBy: { version: 'desc' }, omit: { snapshot: true, changes: true } });
/**
 * The version that counts now. A demo version stops counting once the demo medicines are removed,
 * and never counts on a live website. It stays in the history.
 */
export async function latestDisclosure(tx: Tx = db) {
  const row = await newest(tx);
  if (!row?.isDemo) return row;
  const { demoMode } = await tx.websiteSettings.findUniqueOrThrow({ where: { id: 1 }, select: { demoMode: true } });
  return demoMode && (await tx.medicine.count({ where: { isDemo: true } })) ? row : null;
}
const snapshotOf = async (tx: Tx, row: { id: number } | null) => (row ? itemsOf(await tx.stockDisclosure.findUnique({ where: { id: row.id }, select: { snapshot: true } })) : []);
const itemsOf = (row: { snapshot: Prisma.JsonValue } | null) => (row?.snapshot ?? []) as unknown as SnapshotItem[];

export async function previewDisclosure() {
  const [items, last, any] = await Promise.all([loadDraft(), latestDisclosure(), newest(db)]);
  return {
    draftHash: checksum(items),
    nextVersion: (any?.version ?? 0) + 1,
    counts: countStock(items),
    problems: validateDraft(items),
    changes: diffStock(await snapshotOf(db, last), items),
    isDemo: items.some((i) => i.isDemo),
    lastPublishedAt: last?.publishedAt ?? null,
  };
}

export async function publishDisclosure(req: Request, draftHash: string, note: string) {
  return db.$transaction(
    async (tx) => {
      // One publish at a time, so version numbers never clash.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(72601)`;
      const items = await loadDraft(tx);
      if (checksum(items) !== draftHash) throw new HttpError(409, 'Stock changed after you opened this preview. Review it again, then publish.');
      const problems = validateDraft(items);
      if (problems.length) throw new HttpError(422, `Fix ${problems.length} stock ${problems.length === 1 ? 'entry' : 'entries'} before publishing`);
      const isDemo = items.some((i) => i.isDemo);
      const { demoMode } = await tx.websiteSettings.findUniqueOrThrow({ where: { id: 1 }, select: { demoMode: true } });
      if (isDemo && !demoMode) throw new HttpError(422, 'Demo medicines cannot be published on a live website. Remove the demo data first.');
      const last = await latestDisclosure(tx);
      const any = await newest(tx);
      const changes = diffStock(await snapshotOf(tx, last), items);
      const counts = countStock(items);
      const row = await tx.stockDisclosure.create({
        data: {
          version: (any?.version ?? 0) + 1,
          isDemo,
          publishedAt: new Date(),
          publishedBy: `${req.admin.name} (${req.admin.email})`,
          note,
          itemCount: counts.total,
          inStockCount: counts.inStock,
          limitedCount: counts.limited,
          outOfStockCount: counts.outOfStock,
          snapshot: items as unknown as Prisma.InputJsonValue,
          changes: changes as unknown as Prisma.InputJsonValue,
          checksum: draftHash,
        },
        omit: { snapshot: true, changes: true },
      });
      await audit(
        req,
        { action: 'published', entity: 'Weekly disclosure', entityId: row.version, summary: `Published ${isDemo ? 'DEMO ' : ''}version ${row.version}: ${counts.total} medicines, ${changes.length} changes` },
        tx,
      );
      return row;
    },
    { timeout: 30_000 },
  );
}

// The latest snapshot is parsed once and reused until a newer version is published.
let cached: { id: number; version: number; publishedAt: Date; isDemo: boolean; items: SnapshotItem[] } | null = null;
export async function publishedStock() {
  const head = await latestDisclosure();
  if (!head) return null;
  if (cached?.id !== head.id) {
    const row = await db.stockDisclosure.findUniqueOrThrow({ where: { id: head.id } });
    cached = { id: row.id, version: row.version, publishedAt: row.publishedAt, isDemo: row.isDemo, items: itemsOf(row) };
  }
  return cached!;
}

const IST_MS = 5.5 * 3600_000;
/** Due N days after the last publish, at the configured Indian time. */
export function disclosureTiming(
  lastPublishedAt: Date | null,
  s: { disclosureIntervalDays: number; disclosureTime: string; reminderLeadHours: number },
  now = new Date(),
): DisclosureTiming {
  if (!lastPublishedAt) return { state: 'never', lastPublishedAt: null, dueAt: null };
  const [h, m] = s.disclosureTime.split(':').map(Number) as [number, number];
  const ist = new Date(lastPublishedAt.getTime() + IST_MS);
  const due = new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate() + s.disclosureIntervalDays, h, m) - IST_MS);
  const state = now >= due ? 'overdue' : now.getTime() >= due.getTime() - s.reminderLeadHours * 3600_000 ? 'due_soon' : 'ok';
  return { state, lastPublishedAt: lastPublishedAt.toISOString(), dueAt: due.toISOString() };
}
