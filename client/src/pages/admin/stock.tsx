import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { STOCK_LABEL, STOCK_STATUSES, stockConflict, type StockStatus } from '@shared/schemas.ts';
import type { SnapshotItem } from '@shared/types.ts';
import { Page, SaveBar } from '@/components/admin-ui';
import { Empty, Failed, Loading, Pager } from '@/components/states';
import { DemoTag } from '@/components/status';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input, NativeSelect } from '@/components/ui/input';
import { Table, Td, Th, Tr } from '@/components/ui/table';
import { api, useApi } from '@/lib/api';
import { useAction } from '@/lib/form';
import { cn, formatDateTime, plural } from '@/lib/utils';

type Edit = { status: StockStatus; quantity: number | null };
const SIZE = 40;
const tone: Record<StockStatus, string> = { IN_STOCK: 'bg-leaf-600 text-white', LIMITED: 'bg-amber-500 text-navy-950', OUT_OF_STOCK: 'bg-navy-700 text-white' };
const short: Record<StockStatus, string> = { IN_STOCK: 'In', LIMITED: 'Limited', OUT_OF_STOCK: 'Out' };

export function Stock() {
  const { data, error, refetch } = useApi<SnapshotItem[]>('/admin/stock');
  const { run, busy } = useAction();
  const [edits, setEdits] = useState<Record<number, Edit>>({});
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const count = Object.keys(edits).length;

  useEffect(() => {
    if (!count) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [count]);

  const rows = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    // Filters use the saved status, so a row does not vanish while it is being edited.
    return (data ?? []).filter((i) => (!status || i.status === status) && words.every((w) => `${i.name} ${i.genericName} ${i.manufacturer}`.toLowerCase().includes(w)));
  }, [data, q, status]);
  const pages = Math.max(1, Math.ceil(rows.length / SIZE));
  const shown = rows.slice((Math.min(page, pages) - 1) * SIZE, Math.min(page, pages) * SIZE);
  const valueOf = (i: SnapshotItem): Edit => edits[i.id] ?? { status: i.status, quantity: i.quantity };
  const change = (items: SnapshotItem[], next: Partial<Edit>) =>
    setEdits((old) => {
      const out = { ...old };
      for (const i of items) {
        const v = { ...(old[i.id] ?? { status: i.status, quantity: i.quantity }), ...next };
        // Marking something out of stock empties its count, and bringing it back clears the zero.
        if (next.status === 'OUT_OF_STOCK' && v.quantity !== null) v.quantity = 0;
        else if (next.status && next.status !== 'OUT_OF_STOCK' && v.quantity === 0) v.quantity = null;
        if (v.status === i.status && v.quantity === i.quantity) delete out[i.id];
        else out[i.id] = v;
      }
      return out;
    });
  const save = () =>
    run(async () => {
      await api('/admin/stock', { method: 'PUT', body: { items: Object.entries(edits).map(([id, e]) => ({ medicineId: Number(id), ...e })) } });
      setEdits({});
      setPicked(new Set());
    }, 'Stock saved. Publish it from Weekly Disclosure.', '/admin/stock', '/admin/disclosures/preview', '/admin/dashboard', '/admin/medicines');
  const pickedRows = (data ?? []).filter((i) => picked.has(i.id));
  const allPicked = shown.length > 0 && shown.every((i) => picked.has(i.id));
  const toggle = (ids: number[], on: boolean) => setPicked((p) => { const n = new Set(p); ids.forEach((id) => (on ? n.add(id) : n.delete(id))); return n; });

  // The same controls appear in the table on wide screens and in the list on phones.
  const conflictOf = (i: SnapshotItem) => stockConflict(valueOf(i).status, valueOf(i).quantity);
  const pick = (i: SnapshotItem) => <Checkbox aria-label={`Select ${i.name}`} checked={picked.has(i.id)} onCheckedChange={(c) => toggle([i.id], !!c)} />;
  const about = (i: SnapshotItem) => (
    <>
      <span className="font-medium text-navy-900">{i.name}</span> {i.isDemo && <DemoTag className="ml-1" />}
      <span className="block text-muted-foreground">{i.packSize}, {i.manufacturer}</span>
      {conflictOf(i) && <span role="alert" className="mt-1 block text-destructive">{conflictOf(i)}</span>}
    </>
  );
  const statusButtons = (i: SnapshotItem) => (
    <div role="group" aria-label={`Stock of ${i.name}`} className="inline-flex rounded-md border bg-white p-0.5">
      {STOCK_STATUSES.map((s) => (
        <button key={s} type="button" aria-pressed={valueOf(i).status === s} title={STOCK_LABEL[s]} onClick={() => change([i], { status: s })} className={cn('h-9 rounded-sm px-3 text-sm font-medium transition-colors', valueOf(i).status === s ? tone[s] : 'text-muted-foreground hover:bg-accent')}>{short[s]}</button>
      ))}
    </div>
  );
  const quantityInput = (i: SnapshotItem, width: string) => (
    <Input type="number" min={0} inputMode="numeric" aria-label={`Quantity of ${i.name}`} aria-invalid={!!conflictOf(i) || undefined} placeholder="Quantity" className={cn('tabular-nums', width)} value={valueOf(i).quantity ?? ''} onChange={(e) => change([i], { quantity: e.target.value === '' ? null : Math.max(0, Math.min(1_000_000, Math.trunc(Number(e.target.value)))) })} />
  );

  return (
    <Page title="Stock Management" description="Set what is on the shelf. Visitors see these changes after you publish them." actions={<Button asChild variant="outline"><Link to="/admin/disclosure">Review and publish</Link></Button>}>
      <Card className="overflow-hidden">
        <div className="grid gap-3 border-b p-4 sm:grid-cols-[1fr_12rem]">
          <Input type="search" aria-label="Search stock" placeholder="Search medicine, generic name or maker" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
          <NativeSelect aria-label="Stock status" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}><option value="">All stock</option>{STOCK_STATUSES.map((s) => <option key={s} value={s}>{STOCK_LABEL[s]}</option>)}</NativeSelect>
        </div>
        {picked.size > 0 && (
          <div className="flex flex-wrap items-center gap-2 border-b bg-leaf-50 px-5 py-3 text-sm">
            <span className="mr-2 font-medium">{picked.size} selected</span>
            {STOCK_STATUSES.map((s) => <Button key={s} variant="outline" size="sm" onClick={() => change(pickedRows, { status: s })}>Mark {STOCK_LABEL[s].toLowerCase()}</Button>)}
            <Button variant="ghost" size="sm" onClick={() => setPicked(new Set())}>Clear</Button>
          </div>
        )}
        {error ? <div className="p-5"><Failed error={error} retry={refetch} /></div> : !data ? <div className="p-5"><Loading /></div> : !shown.length ? (
          <Empty title={data.length ? 'No medicine matches' : 'No medicines yet'}>{!data.length && <Link className="text-leaf-600 underline" to="/admin/medicines">Add medicines first</Link>}</Empty>
        ) : (
          <>
            <ul className="divide-y md:hidden">
              {shown.map((i) => (
                <li key={i.id} className={cn('px-4 py-4', edits[i.id] && 'bg-leaf-50/60')}>
                  <div className="flex gap-3">{pick(i)}<div className="min-w-0 text-sm">{about(i)}</div></div>
                  <div className="mt-3 flex items-center justify-between gap-3">{statusButtons(i)}{quantityInput(i, 'w-24')}</div>
                </li>
              ))}
            </ul>
            <div className="hidden md:block">
              <Table>
                <thead><tr><Th className="w-10"><Checkbox aria-label="Select all on this page" checked={allPicked} onCheckedChange={(v) => toggle(shown.map((i) => i.id), !!v)} /></Th><Th>Medicine</Th><Th>Stock</Th><Th>Quantity</Th><Th>Last updated</Th></tr></thead>
                <tbody>
                  {shown.map((i) => (
                    <Tr key={i.id} className={cn('[&>td]:align-middle', edits[i.id] && 'bg-leaf-50/60 hover:bg-leaf-50')}>
                      <Td>{pick(i)}</Td>
                      <Td className="min-w-40">{about(i)}</Td>
                      <Td className="py-2.5">{statusButtons(i)}</Td>
                      <Td className="py-2.5">{quantityInput(i, 'w-28')}</Td>
                      <Td className="whitespace-nowrap text-muted-foreground">{formatDateTime(i.updatedAt)}</Td>
                    </Tr>
                  ))}
                </tbody>
              </Table>
            </div>
          </>
        )}
        <Pager page={Math.min(page, pages)} pages={pages} onPage={setPage} />
      </Card>
      <SaveBar show={count > 0} busy={busy} text={`${plural(count, 'medicine')} changed`} label="Save stock" onDiscard={() => setEdits({})} onSave={save} />
    </Page>
  );
}
