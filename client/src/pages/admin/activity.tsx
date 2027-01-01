import { useState } from 'react';
import { Page } from '@/components/admin-ui';
import { Empty, Failed, Loading, Pager } from '@/components/states';
import { Card } from '@/components/ui/card';
import { Input, NativeSelect } from '@/components/ui/input';
import { useApi } from '@/lib/api';
import { formatDateTime, plural } from '@/lib/utils';

type Row = { id: number; createdAt: string; actor: string; action: string; entity: string; summary: string; ip: string | null; changes: Record<string, { from: string; to: string }> | null };
const words = (key: string) => (/[ (]/.test(key) ? key : key.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase()));

export function Activity() {
  const [q, setQ] = useState('');
  const [entity, setEntity] = useState('');
  const [page, setPage] = useState(1);
  const { data, error, refetch } = useApi<{ items: Row[]; page: number; pages: number; entities: string[] }>(`/admin/activity?${new URLSearchParams({ q, entity, page: String(page) })}`);
  return (
    <Page title="Activity History" description="Who changed what, and when. This record cannot be edited.">
      <Card className="overflow-hidden">
        <div className="grid gap-3 border-b p-4 sm:grid-cols-[1fr_14rem]">
          <Input type="search" aria-label="Search activity" placeholder="Search activity" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
          <NativeSelect aria-label="Type" value={entity} onChange={(e) => { setEntity(e.target.value); setPage(1); }}><option value="">Everything</option>{data?.entities.map((x) => <option key={x}>{x}</option>)}</NativeSelect>
        </div>
        {error ? <div className="p-5"><Failed error={error} retry={refetch} /></div> : !data ? <div className="p-5"><Loading /></div> : !data.items.length ? <Empty title="No activity matches" /> : (
          <>
            <ul className="divide-y">
              {data.items.map((a) => {
                const changes = Object.entries(a.changes ?? {});
                return (
                  <li key={a.id} className="grid gap-x-6 gap-y-1 px-5 py-4 text-sm md:grid-cols-[11rem_1fr_15rem]">
                    <time dateTime={a.createdAt} className="text-muted-foreground">{formatDateTime(a.createdAt)}</time>
                    <div className="min-w-0">
                      <p className="font-medium break-words text-navy-900">{a.summary}</p>
                      {changes.length > 0 && (
                        <details className="mt-1">
                          <summary className="text-leaf-600 hover:underline">{plural(changes.length, 'change')}</summary>
                          <ul className="mt-2 space-y-1 border-l-2 pl-3">{changes.map(([k, c]) => <li key={k} className="break-words">{words(k)}: <span className="text-muted-foreground">{c.from || 'empty'}</span> → {c.to || 'empty'}</li>)}</ul>
                        </details>
                      )}
                    </div>
                    <p className="min-w-0 break-words text-muted-foreground md:text-right">{a.actor}{a.ip && <span className="block text-xs">{a.ip}</span>}</p>
                  </li>
                );
              })}
            </ul>
            <Pager page={data.page} pages={data.pages} onPage={setPage} />
          </>
        )}
      </Card>
    </Page>
  );
}
