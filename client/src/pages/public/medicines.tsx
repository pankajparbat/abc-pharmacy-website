import { Phone, Search, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { STOCK_LABEL, STOCK_STATUSES, type StockStatus } from '@shared/constants.ts';
import type { Counts, PublicMedicine } from '@shared/types.ts';
import { Facts, PageHead } from '@/components/site-layout';
import { Empty, Failed, Loading, Pager } from '@/components/states';
import { DemoTag, StockTag } from '@/components/status';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Input, NativeSelect } from '@/components/ui/input';
import { Table, Td, Th, Tr } from '@/components/ui/table';
import { useApi } from '@/lib/api';
import { tel, usePublicSite, useTitle } from '@/lib/site';
import { cn, formatDateTime, formatShortDate, plural } from '@/lib/utils';

type Result = { items: PublicMedicine[]; total: number; page: number; pages: number; counts: Counts; categories: string[]; manufacturers: string[]; publishedAt: string | null; version: number | null };
const countOf = (c: Counts, s: StockStatus) => ({ IN_STOCK: c.inStock, LIMITED: c.limited, OUT_OF_STOCK: c.outOfStock })[s];

export function Medicines() {
  const site = usePublicSite();
  useTitle('Medicine stock', site.name);
  const [params, setParams] = useSearchParams();
  const get = (k: string) => params.get(k) ?? '';
  const set = (changes: Record<string, string>) =>
    setParams((old) => {
      const next = new URLSearchParams(old);
      if (!('page' in changes)) next.delete('page');
      for (const [k, v] of Object.entries(changes)) v ? next.set(k, v) : next.delete(k);
      return next;
    }, { replace: true });

  // Typing waits briefly before searching; the address bar holds the filters, so results can be shared.
  const q = get('q');
  const [typed, setTyped] = useState(q);
  useEffect(() => setTyped(q), [q]);
  useEffect(() => {
    if (typed.trim() === q) return;
    const t = setTimeout(() => set({ q: typed.trim() }), 250);
    return () => clearTimeout(t);
  });

  const { data, error, refetch, isPlaceholderData } = useApi<Result>(`/public/medicines?${params}`);
  const [open, setOpen] = useState<PublicMedicine | null>(null);
  const filtered = ['q', 'category', 'manufacturer', 'status'].some((k) => get(k));
  const { dueAt } = site.disclosure;

  return (
    <>
      <PageHead title="Medicine stock">
        {data?.publishedAt ? (
          <>
            <p>
              Published {formatDateTime(data.publishedAt)}. {dueAt && (new Date(dueAt) > new Date() ? `Next update due ${formatShortDate(dueAt)}.` : `The next update was due ${formatShortDate(dueAt)}, so please call to confirm.`)}
            </p>
          </>
        ) : (
          <p>We publish our stock here every week.</p>
        )}
      </PageHead>

      <div className="wrap py-8 md:py-12">
        <div className="grid gap-3 md:grid-cols-[1.6fr_1fr_1fr]">
          <label className="relative block">
            <span className="mb-1.5 block text-sm font-medium">Search</span>
            <Search aria-hidden className="absolute bottom-3.5 left-3.5 size-4 text-muted-foreground" />
            <Input type="search" className="h-11 pl-10 md:text-base" placeholder="Medicine, brand, generic name or composition" value={typed} onChange={(e) => setTyped(e.target.value)} />
          </label>
          {([['category', 'Category', 'All categories', data?.categories], ['manufacturer', 'Manufacturer', 'All manufacturers', data?.manufacturers]] as const).map(([key, label, all, options]) => (
            <label key={key} className="block">
              <span className="mb-1.5 block text-sm font-medium">{label}</span>
              <NativeSelect className="h-11" value={get(key)} onChange={(e) => set({ [key]: e.target.value })}>
                <option value="">{all}</option>
                {options?.map((o) => <option key={o}>{o}</option>)}
              </NativeSelect>
            </label>
          ))}
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-2" role="group" aria-label="Stock status">
          {(['', ...STOCK_STATUSES] as const).map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={get('status') === s}
              onClick={() => set({ status: s })}
              className={cn('h-10 rounded-md border px-3.5 text-sm font-medium transition-colors', get('status') === s ? 'border-navy-900 bg-navy-900 text-white' : 'bg-white text-navy-900 hover:border-navy-200')}
            >
              {s ? STOCK_LABEL[s] : 'All'}
              {data && <span className={cn('ml-2 tabular-nums', get('status') === s ? 'text-navy-100' : 'text-muted-foreground')}>{s ? countOf(data.counts, s) : data.counts.total}</span>}
            </button>
          ))}
          {filtered && <Button variant="ghost" onClick={() => { setTyped(''); setParams({}, { replace: true }); }}><X /> Clear filters</Button>}
        </div>

        <p role="status" className="mt-6 mb-3 text-sm text-muted-foreground">{data ? plural(data.total, 'medicine') : 'Loading'}</p>

        <div className={cn('transition-opacity', isPlaceholderData && 'opacity-60')}>
          {error ? (
            <Failed error={error} retry={refetch} />
          ) : !data ? (
            <Loading rows={6} />
          ) : !data.items.length ? (
            <div className="rounded-lg border">
              <Empty title={filtered ? 'No medicine matches these filters' : 'No stock has been published yet'}>
                <p>{filtered ? 'Check the spelling, try the generic name, or call us to ask.' : 'Call us to check a medicine.'}</p>
                <Button asChild variant="outline" className="mt-5"><a href={tel(site.phone)}><Phone /> Call {site.phone}</a></Button>
              </Empty>
            </div>
          ) : (
            <>
              <ul className="space-y-3 lg:hidden">
                {data.items.map((m) => (
                  <li key={m.id}>
                    <button type="button" onClick={() => setOpen(m)} className="w-full rounded-lg border p-4 text-left hover:border-navy-200">
                      <span className="flex items-start justify-between gap-3">
                        <span className="min-w-0"><span className="block font-semibold text-navy-900">{m.name}</span><span className="block text-sm text-muted-foreground">{m.genericName}</span></span>
                        <StockTag status={m.status} />
                      </span>
                      <span className="mt-3 block text-sm">{[m.strength, m.packSize, m.manufacturer].filter(Boolean).join(' · ')}</span>
                      <span className="mt-1 flex items-center justify-between gap-3 text-xs text-muted-foreground">Updated {formatShortDate(m.updatedAt)}{m.isDemo && <DemoTag />}</span>
                    </button>
                  </li>
                ))}
              </ul>
              <div className="hidden overflow-hidden rounded-lg border lg:block">
                <Table>
                  <thead><tr><Th>Medicine</Th><Th>Generic name and composition</Th><Th>Strength</Th><Th>Manufacturer</Th><Th>Form and pack</Th><Th>Stock</Th><Th>Updated</Th></tr></thead>
                  <tbody>
                    {data.items.map((m) => (
                      <Tr key={m.id}>
                        <Td className="min-w-44">
                          <button type="button" onClick={() => setOpen(m)} className="text-left font-semibold text-navy-900 underline-offset-4 hover:underline">{m.name}</button>
                          <span className="block text-muted-foreground">Brand: {m.brandName}</span>
                          {m.isDemo && <DemoTag />}
                        </Td>
                        <Td className="max-w-80">{m.genericName}<span className="block text-muted-foreground">{m.composition}</span></Td>
                        <Td>{m.strength}</Td>
                        <Td>{m.manufacturer}</Td>
                        <Td>{m.dosageForm}<span className="block text-muted-foreground">{m.packSize}</span></Td>
                        <Td><StockTag status={m.status} />{m.quantity != null && <span className="mt-1 block text-xs text-muted-foreground">Quantity {m.quantity}</span>}</Td>
                        <Td className="whitespace-nowrap text-muted-foreground">{formatShortDate(m.updatedAt)}</Td>
                      </Tr>
                    ))}
                  </tbody>
                </Table>
              </div>
              <Pager page={data.page} pages={data.pages} onPage={(p) => { set({ page: String(p) }); window.scrollTo(0, 0); }} />
            </>
          )}
        </div>
        <p className="mt-10 max-w-3xl border-t pt-6 text-sm text-muted-foreground">
          This list shows availability only. You cannot order or buy medicines here. Do not start, stop or change a medicine using this page: ask your doctor or our pharmacist.
        </p>
      </div>

      <Dialog open={!!open} onOpenChange={(v) => !v && setOpen(null)}>
        {open && (
          <DialogContent title={open.name} description={open.genericName}>
            <div className="flex flex-wrap items-center gap-2"><StockTag status={open.status} />{open.isDemo && <DemoTag />}</div>
            <Facts
              className="mt-4 text-sm"
              rows={[
                ['Brand name', open.brandName], ['Generic name', open.genericName], ['Composition', open.composition], ['Strength', open.strength], ['Dosage form', open.dosageForm],
                ['Pack size', open.packSize], ['Manufacturer', open.manufacturer], ['Category', open.category], ['Quantity', open.quantity != null ? String(open.quantity) : null],
                ['Prescription', open.prescriptionRequired ? 'Required. Bring it to the store.' : 'Not required'], ['Last updated', formatDateTime(open.updatedAt)],
              ]}
            />
            <Button asChild className="mt-5 w-full"><a href={tel(site.phone)}><Phone /> Call to confirm: {site.phone}</a></Button>
          </DialogContent>
        )}
      </Dialog>
    </>
  );
}
