import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { describe, expect, it } from 'vitest';
import { licenceSchema, pharmacistSchema, settingsSchema, stockConflict } from '../shared/schemas.ts';
import type { SnapshotItem } from '../shared/types.ts';
import { openState } from '../client/src/lib/site.ts';
import { localStorage, s3Storage } from '../server/services/storage.ts';
import { checksum, diffStock, disclosureTiming, validateDraft } from '../server/services/stock.ts';

const item = (over: Partial<SnapshotItem> = {}): SnapshotItem => ({
  id: 1, name: 'A', brandName: 'A', genericName: 'g', manufacturer: 'm', composition: 'c', strength: '1 mg', dosageForm: 'Tablet', packSize: '10',
  category: 'x', prescriptionRequired: false, status: 'IN_STOCK', quantity: 5, photoId: null, updatedAt: '2026-01-01T00:00:00.000Z', ...over,
});

describe('disclosure deadline', () => {
  const s = { disclosureIntervalDays: 7, disclosureTime: '20:00', reminderLeadHours: 24 };
  const published = new Date('2026-12-01T06:00:00Z'); // 11:30 am, 1 December, India
  const at = (iso: string) => disclosureTiming(published, s, new Date(iso));

  it('is due at the set Indian time, seven days later', () => expect(at('2026-12-02T00:00:00Z').dueAt).toBe('2026-12-08T14:30:00.000Z'));
  it('moves from ok to due soon to overdue exactly on time', () => {
    expect(at('2026-12-07T14:29:59Z').state).toBe('ok');
    expect(at('2026-12-07T14:30:00Z').state).toBe('due_soon');
    expect(at('2026-12-08T14:29:59Z').state).toBe('due_soon');
    expect(at('2026-12-08T14:30:00Z').state).toBe('overdue');
  });
  it('uses the Indian date when that differs from UTC', () =>
    expect(disclosureTiming(new Date('2026-12-01T20:00:00Z'), s, published).dueAt).toBe('2026-12-09T14:30:00.000Z'));
  it('reports a pharmacy that never published', () => expect(disclosureTiming(null, s).state).toBe('never'));
});

describe('stock rules', () => {
  it('finds contradictions between status and quantity', () => {
    expect(stockConflict('IN_STOCK', 0)).toBeTruthy();
    expect(stockConflict('LIMITED', 0)).toBeTruthy();
    expect(stockConflict('OUT_OF_STOCK', 3)).toBeTruthy();
    expect(stockConflict('OUT_OF_STOCK', 0)).toBeNull();
    expect(stockConflict('IN_STOCK', null)).toBeNull();
  });
  it('refuses an empty list', () => expect(validateDraft([])).toHaveLength(1));
  it('describes additions, removals and changes', () => {
    const d = diffStock([item(), item({ id: 2, name: 'B' })], [item({ status: 'LIMITED', quantity: null }), item({ id: 3, name: 'C' })]);
    expect(d.map((c) => [c.type, c.id])).toEqual([['changed', 1], ['added', 3], ['removed', 2]]);
    expect(d[0]!.fields).toEqual([{ field: 'Stock', from: 'In Stock', to: 'Limited Stock' }, { field: 'Quantity', from: '5', to: 'not given' }]);
  });
  it('gives the same checksum whatever the key order', () => {
    const reversed = Object.fromEntries(Object.entries(item()).reverse()) as SnapshotItem;
    expect(checksum([reversed])).toBe(checksum([item()]));
    expect(checksum([item({ quantity: 6 })])).not.toBe(checksum([item()]));
  });
});

describe('form rules', () => {
  const errors = (r: { success: boolean; error?: { issues: { path: PropertyKey[] }[] } }) => r.error?.issues.map((i) => i.path.join('.')) ?? [];
  const licence = { numbers: [{ type: 'Form 20', number: 'X' }], licenceHolder: 'H', premisesAddress: 'P' };
  it('needs evidence before details count as checked', () =>
    expect(errors(licenceSchema.safeParse({ ...licence, verification: 'INDEPENDENTLY_CHECKED' }))).toEqual(['verificationSource', 'verificationReference', 'verifiedOn']));
  it('refuses a check dated in the future', () =>
    expect(errors(licenceSchema.safeParse({ ...licence, verification: 'INDEPENDENTLY_CHECKED', verificationSource: 's', verificationReference: 'r', verifiedOn: '2999-01-01' }))).toEqual(['verifiedOn']));
  it('needs consent before a pharmacist is public', () =>
    expect(errors(pharmacistSchema.safeParse({ fullName: 'N', registrationNumber: '1', council: 'C', qualification: 'Q', isPublished: true }))).toEqual(['consentRecordedOn']));
  it('only accepts https addresses, or this computer', () => {
    const url = settingsSchema.shape.siteUrl;
    expect(url.parse('https://www.example.in/')).toBe('https://www.example.in');
    expect(url.safeParse('http://localhost:5173').success).toBe(true);
    for (const bad of ['http://example.in', 'https://example.in/path', 'javascript:alert(1)', 'example.in']) expect(url.safeParse(bad).success).toBe(false);
  });
});

describe('opening hours', () => {
  const hours = Array.from({ length: 7 }, (_, day) => ({ day, closed: day === 0, open: '09:00', close: '21:00' }));
  it('uses Indian time', () => {
    expect(openState(hours, new Date('2026-12-28T03:29:00Z'))).toMatchObject({ open: false, text: 'Opens at 9 am' }); // Monday 8:59 am
    expect(openState(hours, new Date('2026-12-28T03:30:00Z')).open).toBe(true);
    expect(openState(hours, new Date('2026-12-28T15:30:00Z'))).toMatchObject({ open: false, text: 'Opens tomorrow at 9 am' }); // 9 pm
  });
  it('skips closed days', () => expect(openState(hours, new Date('2026-12-26T16:00:00Z')).text).toBe('Opens Monday at 9 am'));
});

describe('file storage', () => {
  it('stays inside its folder', () => expect(() => localStorage('./storage/test').get('../../package.json')).toThrow('Invalid storage key'));

  it('stores, reads and removes files through the S3 protocol, encrypted', async () => {
    const files = new Map<string, Buffer>();
    const seen: Record<string, unknown>[] = [];
    const server = createServer((req, res) => {
      const chunks: Buffer[] = [];
      req.on('data', (c) => chunks.push(c)).on('end', () => {
        const key = req.url!.split('?')[0]!;
        seen.push({ method: req.method, key, sse: req.headers['x-amz-server-side-encryption'], signed: !!req.headers.authorization, acl: req.headers['x-amz-acl'] });
        if (req.method === 'PUT') files.set(key, Buffer.concat(chunks));
        if (req.method === 'DELETE') files.delete(key);
        if (req.method === 'GET' && !files.has(key)) return res.writeHead(404).end();
        res.writeHead(req.method === 'DELETE' ? 204 : 200).end(req.method === 'GET' ? files.get(key) : undefined);
      });
    }).listen(0);
    try {
      const s = s3Storage({ bucket: 'private', region: 'ap-south-1', endpoint: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, accessKeyId: 'a', secretAccessKey: 'b', sse: 'AES256' });
      const body = Buffer.from([0, 255, 10, 13, 7]);
      await s.put('logo/x.png', body, 'image/png');
      expect((await s.get('logo/x.png')).equals(body)).toBe(true);
      await s.remove('logo/x.png');
      await expect(s.get('logo/x.png')).rejects.toThrow();
      expect(seen[0]).toEqual({ method: 'PUT', key: '/private/logo/x.png', sse: 'AES256', signed: true, acl: undefined });
    } finally {
      server.close();
    }
  });
});
