import { FileSpreadsheet, Plus } from 'lucide-react';
import { useDeferredValue, useState } from 'react';
import { DOSAGE_FORMS, medicineSchema, STOCK_LABEL, STOCK_STATUSES, type StockStatus } from '@shared/schemas.ts';
import { Page } from '@/components/admin-ui';
import { AreaField, FileField, SelectField, SwitchField, TextField } from '@/components/fields';
import { RecordSheet } from '@/components/record-sheet';
import { Empty, Failed, Loading, Pager } from '@/components/states';
import { DemoTag, StockTag } from '@/components/status';
import { Confirm } from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input, NativeSelect } from '@/components/ui/input';
import { Table, Td, Th, Tr } from '@/components/ui/table';
import { api, useApi } from '@/lib/api';
import { fillForm, useAction } from '@/lib/form';
import { ImportMedicines } from './import';

type Row = { id: number; isDemo: boolean; name: string; brandName: string; genericName: string; manufacturer: string; strength: string; dosageForm: string; packSize: string; category: string; prescriptionRequired: boolean; photoId: string | null; stock: { status: StockStatus } | null };
type Result = { items: Row[]; total: number; page: number; pages: number; categories: string[]; manufacturers: string[] };
const blank = { name: '', brandName: '', genericName: '', manufacturer: '', composition: '', strength: '', dosageForm: 'Tablet', packSize: '', category: '', prescriptionRequired: false, photoId: null as string | null, status: 'IN_STOCK' as string };
const refresh = ['/admin/medicines', '/admin/stock', '/admin/disclosures/preview', '/admin/dashboard', '/admin/launch'];

export function MedicinesAdmin() {
  const [q, setQ] = useState('');
  const [category, setCategory] = useState('');
  const [archived, setArchived] = useState(false);
  const [page, setPage] = useState(1);
  const search = useDeferredValue(q);
  const { data, error, refetch } = useApi<Result>(`/admin/medicines?${new URLSearchParams({ q: search, category, archived: archived ? '1' : '', page: String(page) })}`);
  const [editing, setEditing] = useState<Row | 'new' | null>(null);
  const [importing, setImporting] = useState(false);
  const { run } = useAction();
  const row = editing === 'new' ? null : editing;
  const filter = (apply: () => void) => { apply(); setPage(1); };
  return (
    <Page title="Medicine Management" description="Your list of medicines. Changes reach the website when you publish the next disclosure." actions={<><Button variant="outline" onClick={() => setImporting(true)}><FileSpreadsheet /> Import from Excel</Button><Button variant="green" onClick={() => setEditing('new')}><Plus /> Add medicine</Button></>}>
      <Card className="overflow-hidden">
        <div className="grid gap-3 border-b p-4 sm:grid-cols-[1fr_14rem_11rem]">
          <Input type="search" aria-label="Search medicines" placeholder="Search name, generic, maker or composition" value={q} onChange={(e) => filter(() => setQ(e.target.value))} />
          <NativeSelect aria-label="Category" value={category} onChange={(e) => filter(() => setCategory(e.target.value))}><option value="">All categories</option>{data?.categories.map((c) => <option key={c}>{c}</option>)}</NativeSelect>
          <NativeSelect aria-label="Show" value={archived ? '1' : ''} onChange={(e) => filter(() => setArchived(!!e.target.value))}><option value="">Active</option><option value="1">Archived</option></NativeSelect>
        </div>
        {error ? <div className="p-5"><Failed error={error} retry={refetch} /></div> : !data ? <div className="p-5"><Loading /></div> : !data.items.length ? (
          <Empty title={q || category ? 'No medicine matches' : archived ? 'Nothing is archived' : 'No medicines yet'}>{!q && !category && !archived && 'Add the medicines you keep, then set their stock.'}</Empty>
        ) : (
          <>
            <Table>
              <thead><tr><Th>Medicine</Th><Th>Generic name</Th><Th>Manufacturer</Th><Th>Form and pack</Th><Th>Stock</Th><Th><span className="sr-only">Actions</span></Th></tr></thead>
              <tbody>
                {data.items.map((m) => (
                  <Tr key={m.id}>
                    <Td className="min-w-44">
                      <div className="flex items-center gap-2.5">
                        {m.photoId && <img src={`/api/admin/documents/${m.photoId}/file`} alt="" className="size-9 shrink-0 rounded-md border object-contain" />}
                        <div>
                          <span className="font-medium text-navy-900">{m.name}</span>
                          <span className="block text-muted-foreground">{m.category}{m.prescriptionRequired && ', prescription'}</span>
                          {m.isDemo && <DemoTag />}
                        </div>
                      </div>
                    </Td>
                    <Td className="min-w-40">{m.genericName}<span className="block text-muted-foreground">{m.strength}</span></Td>
                    <Td>{m.manufacturer}</Td>
                    <Td className="whitespace-nowrap">{m.dosageForm}<span className="block text-muted-foreground">{m.packSize}</span></Td>
                    <Td><StockTag status={m.stock?.status ?? 'OUT_OF_STOCK'} /></Td>
                    <Td className="py-2.5 text-right whitespace-nowrap">
                      {archived ? (
                        <Button variant="outline" size="sm" onClick={() => run(() => api(`/admin/medicines/${m.id}/restore`, { method: 'POST' }), 'Medicine restored', ...refresh)}>Restore</Button>
                      ) : (
                        <>
                          <Button variant="outline" size="sm" onClick={() => setEditing(m)}>Edit<span className="sr-only"> {m.name}</span></Button>
                          <Confirm destructive={false} title={`Archive ${m.name}?`} description="It leaves the website at your next disclosure. You can restore it at any time, and past disclosures keep it." action="Archive" onConfirm={() => run(() => api(`/admin/medicines/${m.id}/archive`, { method: 'POST' }), 'Medicine archived', ...refresh)}>
                            <Button variant="ghost" size="sm">Archive<span className="sr-only"> {m.name}</span></Button>
                          </Confirm>
                        </>
                      )}
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
            <Pager page={data.page} pages={data.pages} onPage={setPage} />
          </>
        )}
      </Card>
      {importing && <ImportMedicines refresh={refresh} onClose={() => setImporting(false)} />}
      {editing && (
        <RecordSheet title={row ? 'Edit medicine' : 'Add medicine'} schema={medicineSchema} path="/admin/medicines" id={row?.id} refresh={refresh} done="Medicine saved" onClose={() => setEditing(null)} initial={fillForm(blank, row, [], ['photoId'])}>
          {(form) => (
            <>
              {row?.isDemo && <p className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm"><DemoTag className="mr-2" /> You can try editing this one, but it stays demo data and is removed before you go live. Add your own medicines separately.</p>}
              <TextField label="Medicine name" field={form.field('name')} hint="As visitors will see it." />
              <div className="grid gap-5 sm:grid-cols-2">
                <TextField label="Brand name" field={form.field('brandName')} />
                <TextField label="Generic name" field={form.field('genericName')} />
              </div>
              <AreaField label="Composition" rows={2} field={form.field('composition')} />
              <div className="grid gap-5 sm:grid-cols-2">
                <TextField label="Strength" optional field={form.field('strength')} placeholder="500 mg" />
                <SelectField label="Dosage form" field={form.field('dosageForm')} options={[...new Set([...DOSAGE_FORMS, form.values.dosageForm])]} />
                <TextField label="Pack size" field={form.field('packSize')} placeholder="Strip of 10" />
                <TextField label="Category" field={form.field('category')} list="categories" />
              </div>
              <TextField label="Manufacturer" field={form.field('manufacturer')} list="manufacturers" />
              <datalist id="categories">{data?.categories.map((c) => <option key={c} value={c} />)}</datalist>
              <datalist id="manufacturers">{data?.manufacturers.map((c) => <option key={c} value={c} />)}</datalist>
              {!row && <SelectField label="Stock" field={form.field('status')} options={STOCK_STATUSES.map((s) => ({ value: s, label: STOCK_LABEL[s] }))} />}
              <SwitchField label="Needs a prescription" field={form.field('prescriptionRequired')} />
              <FileField kind="MEDICINE_PHOTO" image label="Photo" hint="Shown on the public medicine stock page. PNG, JPG or WEBP, up to 5 MB." field={form.field('photoId')} />
            </>
          )}
        </RecordSheet>
      )}
    </Page>
  );
}
