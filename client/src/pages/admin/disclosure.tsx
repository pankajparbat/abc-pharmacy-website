import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { Counts, DisclosureTiming, StockChange } from '@shared/types.ts';
import { DownloadButton, Notice, Page } from '@/components/admin-ui';
import { Empty, Failed, Loading, Pager } from '@/components/states';
import { Button } from '@/components/ui/button';
import { DemoTag } from '@/components/status';
import { Card, CardHeader } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/input';
import { Table, Td, Th, Tr } from '@/components/ui/table';
import { api, useApi } from '@/lib/api';
import { useAction } from '@/lib/form';
import { formatDateTime, plural } from '@/lib/utils';
import { TimingNotice, type DisclosureRow } from './dashboard';

type Preview = { draftHash: string; nextVersion: number; counts: Counts; problems: { medicineId: number | null; label: string; message: string }[]; changes: StockChange[]; timing: DisclosureTiming; isDemo: boolean };
type History = { items: DisclosureRow[]; page: number; pages: number };

const verb = { added: 'Added', removed: 'Removed', changed: 'Changed' } as const;
export const Changes = ({ changes }: { changes: StockChange[] }) => (
  <ul className="divide-y">
    {changes.map((c) => (
      <li key={`${c.type}-${c.id}`} className="grid gap-x-5 gap-y-1 px-5 py-3 text-sm sm:grid-cols-[5rem_1fr]">
        <span className="text-muted-foreground">{verb[c.type]}</span>
        <div className="min-w-0">
          <span className="font-medium text-navy-900">{c.label}</span>
          {c.fields.map((f) => <span key={f.field} className="block break-words">{f.field}: <span className="text-muted-foreground">{f.from}</span> <span aria-label="changed to">→</span> {f.to}</span>)}
        </div>
      </li>
    ))}
  </ul>
);

const Step = ({ n, title, children, last }: { n: number; title: string; children: React.ReactNode; last?: boolean }) => (
  <li className="relative grid grid-cols-[2rem_1fr] gap-4 pb-8 last:pb-0">
    {!last && <span aria-hidden className="absolute top-9 bottom-1 left-4 w-px bg-border" />}
    <span aria-hidden className="grid size-8 place-items-center rounded-full bg-navy-900 text-sm font-medium text-white">{n}</span>
    <div className="min-w-0"><h2 className="pt-1 text-base">{title}</h2><div className="mt-3">{children}</div></div>
  </li>
);

export function Disclosure() {
  const { data, error, refetch } = useApi<Preview>('/admin/disclosures/preview');
  const [note, setNote] = useState('');
  const [sure, setSure] = useState(false);
  const { run, busy, refresh } = useAction();
  const [viewing, setViewing] = useState<number | null>(null);

  const publish = async () => {
    const ok = await run(() => api('/admin/disclosures', { method: 'POST', body: { draftHash: data!.draftHash, note } }), `Version ${data!.nextVersion} is live on the website`, '/admin/disclosures/preview', '/admin/disclosures', '/admin/dashboard', '/public/site', '/public/medicines');
    setSure(false);
    if (ok) setNote('');
    else await refresh('/admin/disclosures/preview');
  };

  return (
    <Page title="Weekly Disclosure" description="Check what changed, then publish it. Each published version is kept and cannot be edited.">
      {error && !data ? <Failed error={error} retry={refetch} /> : !data ? <Loading /> : (
        <div className="space-y-5">
          <TimingNotice timing={data.timing} />
          {data.timing.state === 'ok' && <Notice tone="green">Published {formatDateTime(data.timing.lastPublishedAt)}. Next due by {formatDateTime(data.timing.dueAt)}.</Notice>}
          <Card className="p-5 md:p-7">
            <ol>
              <Step n={1} title="Update stock">
                <p className="text-sm text-muted-foreground">{plural(data.counts.total, 'medicine')}: {data.counts.inStock} in stock, {data.counts.limited} limited, {data.counts.outOfStock} out of stock.</p>
                <Button asChild variant="outline" size="sm" className="mt-3"><Link to="/admin/stock">Open Stock Management</Link></Button>
              </Step>
              <Step n={2} title={data.problems.length ? `Fix ${plural(data.problems.length, 'entry', 'entries')}` : 'Entries checked'}>
                {data.problems.length ? (
                  <ul className="space-y-2 text-sm">{data.problems.map((p) => <li key={p.medicineId ?? 0} className="rounded-md bg-destructive/8 px-4 py-2.5"><strong className="font-medium">{p.label}.</strong> {p.message}.</li>)}</ul>
                ) : <p className="text-sm text-muted-foreground">No contradictions between stock status and quantity.</p>}
              </Step>
              <Step n={3} title={data.changes.length ? `Preview ${plural(data.changes.length, 'change')}` : 'No changes since the last version'}>
                {data.changes.length ? <div className="max-h-96 overflow-y-auto rounded-md border"><Changes changes={data.changes} /></div> : <p className="text-sm text-muted-foreground">You can still publish, to confirm that this week’s stock is the same.</p>}
              </Step>
              <Step n={4} title={`Publish version ${data.nextVersion}`} last>
                {data.isDemo && <p className="mb-4 max-w-xl text-sm"><DemoTag className="mr-2" /> This list contains demo medicines. You can publish it for practice, and visitors will see it labelled as demo data.</p>}
                <label className="block max-w-xl text-sm font-medium">Note for your records <span className="font-normal text-muted-foreground">(optional, not public)</span><Textarea rows={2} maxLength={500} className="mt-1.5 min-h-16 font-normal" value={note} onChange={(e) => setNote(e.target.value)} /></label>
                <label className="mt-4 flex max-w-xl items-start gap-3 text-sm"><Checkbox checked={sure} onCheckedChange={(v) => setSure(!!v)} disabled={!!data.problems.length} /> I have checked this list against the shelf, and it is correct.</label>
                <Button variant="green" size="lg" className="mt-5" disabled={!sure || busy || !!data.problems.length} onClick={publish}>{busy ? 'Publishing' : 'Publish to website'}</Button>
              </Step>
            </ol>
          </Card>
          <HistoryCard onView={setViewing} />
        </div>
      )}
      {viewing && <Version version={viewing} onClose={() => setViewing(null)} />}
    </Page>
  );
}

function HistoryCard({ onView }: { onView: (version: number) => void }) {
  const [page, setPage] = useState(1);
  const { data, error, refetch } = useApi<History>(`/admin/disclosures?page=${page}`);
  return (
    <Card className="overflow-hidden">
      <CardHeader title="Published versions"><div className="flex gap-2"><DownloadButton size="sm" path="/admin/reports/history.pdf">PDF</DownloadButton><DownloadButton size="sm" path="/admin/reports/history.xlsx">Excel</DownloadButton></div></CardHeader>
      {error ? <div className="p-5"><Failed error={error} retry={refetch} /></div> : !data ? <div className="p-5"><Loading /></div> : !data.items.length ? <Empty title="Nothing published yet" /> : (
        <>
          <Table>
            <thead><tr><Th>Version</Th><Th>Published</Th><Th>By</Th><Th className="text-right">Medicines</Th><Th className="text-right">In</Th><Th className="text-right">Limited</Th><Th className="text-right">Out</Th><Th><span className="sr-only">Actions</span></Th></tr></thead>
            <tbody>
              {data.items.map((d) => (
                <Tr key={d.id}>
                  <Td className="font-medium">{d.version}{d.isDemo && <span className="block"><DemoTag /></span>}</Td><Td className="whitespace-nowrap">{formatDateTime(d.publishedAt)}{d.note && <span className="block max-w-56 whitespace-normal text-muted-foreground">{d.note}</span>}</Td><Td className="min-w-40 break-words">{d.publishedBy}</Td>
                  <Td className="text-right tabular-nums">{d.itemCount}</Td><Td className="text-right tabular-nums">{d.inStockCount}</Td><Td className="text-right tabular-nums">{d.limitedCount}</Td><Td className="text-right tabular-nums">{d.outOfStockCount}</Td>
                  <Td className="py-2.5 text-right"><Button variant="outline" size="sm" onClick={() => onView(d.version)}>View<span className="sr-only"> version {d.version}</span></Button></Td>
                </Tr>
              ))}
            </tbody>
          </Table>
          <Pager page={data.page} pages={data.pages} onPage={setPage} />
        </>
      )}
    </Card>
  );
}

function Version({ version, onClose }: { version: number; onClose: () => void }) {
  const { data, error } = useApi<DisclosureRow & { changes: StockChange[]; checksum: string }>(`/admin/disclosures/${version}`);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl" title={`Version ${version}`} description={data && `Published ${formatDateTime(data.publishedAt)} by ${data.publishedBy}`}>
        {error ? <Failed error={error} /> : !data ? <Loading /> : (
          <>
            <div className="flex flex-wrap gap-2"><DownloadButton path={`/admin/reports/stock.pdf?version=${version}`}>Full list (PDF)</DownloadButton><DownloadButton path={`/admin/reports/stock.xlsx?version=${version}`}>Full list (Excel)</DownloadButton></div>
            <h3 className="mt-6 mb-2 text-sm">{data.changes.length ? `${plural(data.changes.length, 'change')} from the version before` : 'No changes from the version before'}</h3>
            {data.changes.length > 0 && <div className="max-h-80 overflow-y-auto rounded-md border"><Changes changes={data.changes} /></div>}
            <p className="mt-5 text-xs break-all text-muted-foreground">Checksum: <span className="font-mono">{data.checksum}</span></p>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
