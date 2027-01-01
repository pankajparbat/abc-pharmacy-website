import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { STOCK_LABEL } from '@shared/schemas.ts';
import type { Counts, DisclosureTiming, Launch } from '@shared/types.ts';
import { Notice, Page } from '@/components/admin-ui';
import { Empty, Failed, Loading } from '@/components/states';
import { DemoTag } from '@/components/status';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { Table, Td, Th, Tr } from '@/components/ui/table';
import { useApi } from '@/lib/api';
import { CheckList } from './launch';
import { formatDate, formatDateTime, plural, relativeDay } from '@/lib/utils';

export type DisclosureRow = { id: number; isDemo: boolean; version: number; publishedAt: string; publishedBy: string; note: string; itemCount: number; inStockCount: number; limitedCount: number; outOfStockCount: number };
type Data = {
  counts: Counts; unpublishedChanges: number; problems: number; timing: DisclosureTiming; disclosures: DisclosureRow[];
  activity: { id: number; createdAt: string; actor: string; summary: string }[]; expiring: { label: string; date: string; to: string }[]; launch: Launch;
};

export function TimingNotice({ timing }: { timing: DisclosureTiming }) {
  const go = <Button asChild size="sm"><Link to="/admin/disclosure">Review and publish</Link></Button>;
  if (timing.state === 'never') return <Notice action={go}>You have not published your stock yet. Visitors see an empty list until you do.</Notice>;
  if (timing.state === 'overdue') return <Notice tone="red" action={go}><strong className="font-semibold">Your stock disclosure is overdue.</strong> It was due on {formatDateTime(timing.dueAt)}.</Notice>;
  if (timing.state === 'due_soon') return <Notice action={go}><strong className="font-semibold">Your stock disclosure is due soon,</strong> by {formatDateTime(timing.dueAt)}.</Notice>;
  return null;
}

/** One bar split by stock status, with every value written out below it. */
function StockBar({ counts }: { counts: Counts }) {
  const parts = [
    { label: STOCK_LABEL.IN_STOCK, n: counts.inStock, colour: 'bg-leaf-600' },
    { label: STOCK_LABEL.LIMITED, n: counts.limited, colour: 'bg-amber-500' },
    { label: STOCK_LABEL.OUT_OF_STOCK, n: counts.outOfStock, colour: 'bg-navy-200' },
  ];
  const share = (n: number) => `${Math.round((n / counts.total) * 100)}%`;
  return (
    <div>
      <div aria-hidden className="flex h-3 gap-0.5">
        {parts.filter((p) => p.n).map((p) => <div key={p.label} title={`${p.label}: ${p.n} (${share(p.n)})`} className={`${p.colour} first:rounded-l-sm last:rounded-r-sm`} style={{ flexGrow: p.n, flexBasis: 0, minWidth: 4 }} />)}
      </div>
      <dl className="mt-5 grid grid-cols-3 gap-4">
        {parts.map((p) => (
          <div key={p.label}>
            <dt className="flex items-center gap-2 text-sm text-muted-foreground"><span aria-hidden className={`size-2.5 rounded-xs ${p.colour}`} />{p.label}</dt>
            <dd className="mt-1 text-2xl font-semibold text-navy-900">{p.n}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export function Dashboard() {
  const { data, error, refetch } = useApi<Data>('/admin/dashboard');
  if (error && !data) return <Page title="Dashboard"><Failed error={error} retry={refetch} /></Page>;
  if (!data) return <Page title="Dashboard"><Loading /></Page>;
  const checks = data.launch.checks.filter((c) => c.required);
  const todo = checks.filter((c) => !c.done);
  return (
    <Page title="Dashboard" description={data.timing.lastPublishedAt ? `Stock last published ${relativeDay(data.timing.lastPublishedAt)}. Next due ${formatDateTime(data.timing.dueAt)}.` : undefined} actions={<Button asChild variant="green"><Link to="/admin/stock">Update stock</Link></Button>}>
      <div className="space-y-5">
        <TimingNotice timing={data.timing} />
        {data.expiring.map((e) => (
          <Notice key={e.label} tone={new Date(e.date) < new Date() ? 'red' : 'amber'} action={<Button asChild size="sm" variant="outline"><Link to={e.to}>Update</Link></Button>}>
            {e.label} {new Date(e.date) < new Date() ? 'passed' : 'reaches'} its valid-until date on {formatDate(e.date)}.
          </Notice>
        ))}
        <div className="grid gap-5 lg:grid-cols-[1.5fr_1fr]">
          <Card>
            <CardHeader title={plural(data.counts.total, 'medicine')} description="Your working stock, including changes you have not published." />
            <div className="p-5">
              {data.counts.total ? <StockBar counts={data.counts} /> : <Empty title="No medicines yet"><Link className="text-leaf-600 underline" to="/admin/medicines">Add your first medicine</Link></Empty>}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t px-5 py-4 text-sm">
              <span>{data.problems ? <span className="text-destructive">{plural(data.problems, 'entry', 'entries')} to fix before publishing</span> : data.unpublishedChanges ? `${plural(data.unpublishedChanges, 'change')} not published yet` : 'Everything is published'}</span>
              <Link to="/admin/disclosure" className="flex items-center gap-1.5 font-medium text-leaf-600 hover:underline">Weekly disclosure <ArrowRight className="size-4" /></Link>
            </div>
          </Card>
          <Card>
            {data.launch.live ? (
              <>
                <CardHeader title="Your website is live" />
                <div className="space-y-4 p-5 text-sm">
                  <p>Update your stock and publish it by {formatDateTime(data.timing.dueAt)}.</p>
                  <p><a href="/" target="_blank" className="font-medium text-leaf-600 underline underline-offset-4">Open your website</a></p>
                </div>
              </>
            ) : (
              <>
                <CardHeader title="Before you go live" description={`${checks.length - todo.length} of ${checks.length} steps done`}><Link to="/admin/launch" className="text-sm font-medium text-leaf-600 hover:underline">See all</Link></CardHeader>
                {todo.length ? <CheckList checks={todo.slice(0, 3).map((c) => (c.to.startsWith('#') ? { ...c, to: `/admin/launch${c.to}` } : c))} /> : <div className="p-5"><Button asChild variant="green"><Link to="/admin/launch">Go live</Link></Button></div>}
              </>
            )}
          </Card>
        </div>
        <div className="grid gap-5 lg:grid-cols-[1.5fr_1fr]">
          <Card className="overflow-hidden">
            <CardHeader title="Recent disclosures" />
            {data.disclosures.length ? (
              <Table>
                <thead><tr><Th>Version</Th><Th>Published</Th><Th className="text-right">In stock</Th><Th className="text-right">Limited</Th><Th className="text-right">Out</Th></tr></thead>
                <tbody>
                  {data.disclosures.map((d) => (
                    <Tr key={d.id}><Td className="font-medium whitespace-nowrap">{d.version} {d.isDemo && <DemoTag className="ml-1" />}</Td><Td className="whitespace-nowrap">{formatDateTime(d.publishedAt)}</Td><Td className="text-right tabular-nums">{d.inStockCount}</Td><Td className="text-right tabular-nums">{d.limitedCount}</Td><Td className="text-right tabular-nums">{d.outOfStockCount}</Td></Tr>
                  ))}
                </tbody>
              </Table>
            ) : <Empty title="Nothing published yet" />}
          </Card>
          <Card>
            <CardHeader title="Recent activity"><Link to="/admin/activity" className="text-sm font-medium text-leaf-600 hover:underline">See all</Link></CardHeader>
            <ul className="divide-y px-5">
              {data.activity.map((a) => <li key={a.id} className="py-3 text-sm"><span className="block break-words">{a.summary}</span><span className="text-muted-foreground">{formatDateTime(a.createdAt)}</span></li>)}
            </ul>
          </Card>
        </div>
      </div>
    </Page>
  );
}
