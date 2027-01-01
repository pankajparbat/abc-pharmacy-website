import type { Request } from 'express';
import type { Prisma } from '../../generated/prisma/client.ts';
import { db, type Tx } from '../db.ts';

type Entry = {
  action: 'created' | 'updated' | 'deleted' | 'archived' | 'restored' | 'published' | 'uploaded' | 'downloaded' | 'signed in' | 'signed out' | 'sign-in failed';
  entity: string;
  entityId?: string | number;
  summary: string;
  changes?: Record<string, { from: string; to: string }>;
};

export async function audit(req: Request, entry: Entry, tx: Tx = db, actor = req.admin?.email ?? 'unknown') {
  await tx.auditLog.create({
    data: {
      actor,
      ip: req.ip,
      action: entry.action,
      entity: entry.entity,
      entityId: entry.entityId?.toString(),
      summary: entry.summary,
      changes: entry.changes as Prisma.InputJsonValue | undefined,
    },
  });
}

const show = (v: unknown) =>
  v === null || v === undefined ? '' : v instanceof Date ? v.toISOString().slice(0, 10) : typeof v === 'object' && !('toFixed' in v) ? JSON.stringify(v) : String(v);

/** Field-by-field differences between a stored row and the values about to replace it. */
export function changesBetween(before: Record<string, unknown>, after: Record<string, unknown>) {
  const out: Record<string, { from: string; to: string }> = {};
  for (const [key, value] of Object.entries(after)) {
    const from = show(before[key]);
    const to = show(value);
    if (from !== to) out[key] = { from, to };
  }
  return out;
}
