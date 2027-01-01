import { Plus } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { pricingSchema } from '@shared/schemas.ts';
import { DownloadButton, Page } from '@/components/admin-ui';
import { SwitchField, TextField } from '@/components/fields';
import { DemoTag } from '@/components/status';
import { RecordSheet } from '@/components/record-sheet';
import { Empty, Failed, Loading } from '@/components/states';
import { Confirm } from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Table, Td, Th, Tr } from '@/components/ui/table';
import { api, useApi } from '@/lib/api';
import { fillForm, useAction } from '@/lib/form';

type Row = { id: number; isDemo: boolean; manufacturer: string; brandName: string; genericName: string; packSize: string; ptr: string; ptc: string; isPublished: boolean };
const blank = { brandName: '', genericName: '', manufacturer: '', packSize: '', ptr: '', ptc: '', isPublished: true };
const refresh = ['/admin/pricing', '/public/pricing', '/public/site', '/admin/settings', '/admin/launch'];

export function PricingAdmin() {
  const { data, error, refetch } = useApi<{ enabled: boolean; type: string; items: Row[] }>('/admin/pricing');
  const [editing, setEditing] = useState<Row | 'new' | null>(null);
  const [q, setQ] = useState('');
  const { run, busy } = useAction();
  const row = editing === 'new' ? null : editing;
  const items = (data?.items ?? []).filter((i) => `${i.brandName} ${i.genericName} ${i.manufacturer}`.toLowerCase().includes(q.toLowerCase().trim()));
  const setEnabled = (enabled: boolean) => run(() => api('/admin/pricing/enabled', { method: 'PUT', body: { enabled } }), enabled ? 'The pricing page is now public' : 'The pricing page is now hidden', ...refresh);
  return (
    <Page title="Hospital Pricing" description="PTR is what the pharmacy pays. PTC is what the patient pays." actions={<><DownloadButton path="/admin/reports/pricing.pdf">Pricing PDF</DownloadButton><Button variant="green" onClick={() => setEditing('new')}><Plus /> Add price</Button></>}>
      {error ? <Failed error={error} retry={refetch} /> : !data ? <Loading /> : (
        <div className="space-y-5">
          <Card className="flex items-start justify-between gap-6 p-5">
            <div className="max-w-2xl">
              <label htmlFor="enabled" className="font-medium text-navy-900">Show prices on the website</label>
              <p className="mt-1 text-sm text-muted-foreground">
                {data.type === 'HOSPITAL' ? 'Your profile says this is a hospital or in-patient pharmacy.' : <>Your <Link to="/admin/profile" className="text-leaf-600 underline">profile</Link> says this is a retail pharmacy, so this is off. The copy of the UP FSDA order we found asks only hospital pharmacies to publish prices.</>} Price changes go live as soon as you save them.
              </p>
            </div>
            {data.type === 'RETAIL' && !data.enabled ? (
              <Confirm destructive={false} title="Publish prices for a retail pharmacy?" description="Your purchase and selling prices will be public. The copy of the UP FSDA order we found asks this of hospital pharmacies only, so check with your Drug Inspector first." action="Publish prices" onConfirm={() => setEnabled(true)}><Switch id="enabled" checked={false} disabled={busy} /></Confirm>
            ) : (
              <Switch id="enabled" checked={data.enabled} disabled={busy} onCheckedChange={setEnabled} />
            )}
          </Card>
          <Card className="overflow-hidden">
            <div className="border-b p-4"><Input type="search" aria-label="Search prices" placeholder="Search brand, generic name or manufacturer" value={q} onChange={(e) => setQ(e.target.value)} /></div>
            {!items.length ? <Empty title={q ? 'No price matches' : 'No prices yet'} /> : (
              <Table>
                <thead><tr><Th>Brand name</Th><Th>Generic name</Th><Th>Manufacturer</Th><Th>Pack</Th><Th className="text-right">PTR (₹)</Th><Th className="text-right">PTC (₹)</Th><Th><span className="sr-only">Actions</span></Th></tr></thead>
                <tbody>
                  {items.map((p) => (
                    <Tr key={p.id}>
                      <Td className="font-medium text-navy-900">{p.brandName}{p.isDemo && <span className="block"><DemoTag /></span>}{!p.isPublished && <span className="block font-normal text-muted-foreground">Hidden</span>}</Td><Td className="min-w-40">{p.genericName}</Td><Td>{p.manufacturer}</Td><Td className="whitespace-nowrap">{p.packSize}</Td>
                      <Td className="text-right tabular-nums">{p.ptr}</Td><Td className="text-right tabular-nums">{p.ptc}</Td>
                      <Td className="py-2.5 text-right whitespace-nowrap">
                        <Button variant="outline" size="sm" onClick={() => setEditing(p)}>Edit</Button>
                        <Confirm title={`Delete the price for ${p.brandName}?`} description="This removes it from the website and from this list." action="Delete price" onConfirm={() => run(() => api(`/admin/pricing/${p.id}`, { method: 'DELETE' }), 'Price deleted', ...refresh)}><Button variant="ghost" size="sm" className="text-destructive">Delete</Button></Confirm>
                      </Td>
                    </Tr>
                  ))}
                </tbody>
              </Table>
            )}
          </Card>
        </div>
      )}
      {editing && (
        <RecordSheet title={row ? 'Edit price' : 'Add price'} schema={pricingSchema} path="/admin/pricing" id={row?.id} refresh={refresh} done="Price saved" onClose={() => setEditing(null)} initial={fillForm(blank, row)}>
          {(form) => (
            <>
              <TextField label="Manufacturer" field={form.field('manufacturer')} />
              <TextField label="Brand name" field={form.field('brandName')} />
              <TextField label="Generic name" field={form.field('genericName')} />
              <TextField label="Pack size" optional field={form.field('packSize')} />
              <div className="grid gap-5 sm:grid-cols-2">
                <TextField label="PTR (₹ per pack)" inputMode="decimal" field={form.field('ptr')} hint="Price to retail" />
                <TextField label="PTC (₹ per pack)" inputMode="decimal" field={form.field('ptc')} hint="Price to consumer" />
              </div>
              {Number(form.values.ptc) > 0 && Number(form.values.ptc) < Number(form.values.ptr) && <p className="rounded-md bg-amber-50 px-4 py-3 text-sm text-amber-700">The patient price is lower than your purchase price. Check that they are not swapped.</p>}
              <SwitchField label="Show this price" field={form.field('isPublished')} />
            </>
          )}
        </RecordSheet>
      )}
    </Page>
  );
}
