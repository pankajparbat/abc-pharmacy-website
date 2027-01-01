import { useState } from 'react';
import { PageHead } from '@/components/site-layout';
import { DemoTag } from '@/components/status';
import { Empty, Failed, Loading, Pager } from '@/components/states';
import { Input } from '@/components/ui/input';
import { Table, Td, Th, Tr } from '@/components/ui/table';
import { useApi } from '@/lib/api';
import { usePublicSite, useTitle } from '@/lib/site';
import { formatDateTime } from '@/lib/utils';

type Price = { id: number; isDemo: boolean; manufacturer: string; brandName: string; genericName: string; packSize: string; ptr: string; ptc: string };
type Result = { enabled: boolean; items: Price[]; updatedAt: string | null; total: number; page: number; pages: number };

export function Pricing() {
  const site = usePublicSite();
  const title = site.type === 'HOSPITAL' ? 'Hospital pharmacy pricing' : 'Medicine pricing';
  useTitle(title, site.name);
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const { data, error, refetch } = useApi<Result>(`/public/pricing?q=${encodeURIComponent(q)}&page=${page}`);

  if (data && !data.enabled)
    return (
      <PageHead title={title}>
        {site.type === 'HOSPITAL' ? 'This pharmacy has not published its prices yet. Call us to ask about the price of a medicine.' : 'This page is for hospital and in-patient pharmacies. We are a retail pharmacy, so it is not in use. Call us to ask about the price of a medicine.'}
      </PageHead>
    );
  return (
    <>
      <PageHead title={title}>What we pay for a medicine, and what you pay.{data?.updatedAt && ` Last updated ${formatDateTime(data.updatedAt)}.`}</PageHead>
      <div className="wrap py-10 md:py-14">
        <label className="block max-w-md">
          <span className="mb-1.5 block text-sm font-medium">Search</span>
          <Input type="search" className="h-11" placeholder="Brand, generic name or manufacturer" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
        </label>
        <div className="mt-6 overflow-hidden rounded-lg border">
          {error ? <Failed error={error} retry={refetch} /> : !data ? <Loading /> : !data.items.length ? <Empty title={q ? 'No price matches this search' : 'No prices are published yet'} /> : (
            <>
              <Table>
                <thead><tr><Th>Brand name</Th><Th>Generic name</Th><Th>Manufacturer</Th><Th>Pack</Th><Th className="text-right">PTR (₹)</Th><Th className="text-right">PTC (₹)</Th></tr></thead>
                <tbody>
                  {data.items.map((p) => (
                    <Tr key={p.id}>
                      <Td className="font-semibold text-navy-900">{p.brandName}{p.isDemo && <span className="block"><DemoTag /></span>}</Td><Td className="min-w-44">{p.genericName}</Td><Td className="min-w-36">{p.manufacturer}</Td><Td className="whitespace-nowrap">{p.packSize}</Td>
                      <Td className="text-right tabular-nums">{p.ptr}</Td><Td className="text-right font-medium tabular-nums">{p.ptc}</Td>
                    </Tr>
                  ))}
                </tbody>
              </Table>
              <Pager page={data.page} pages={data.pages} onPage={setPage} />
            </>
          )}
        </div>
        <p className="mt-5 text-sm text-muted-foreground">PTR is the price to retail, which the pharmacy pays. PTC is the price to consumer, which the patient pays. Prices are per pack and supplied by the pharmacy.</p>
      </div>
    </>
  );
}
