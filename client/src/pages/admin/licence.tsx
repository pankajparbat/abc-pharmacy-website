import { Plus, Trash2 } from 'lucide-react';
import { LICENCE_TYPES, licenceSchema } from '@shared/schemas.ts';
import { DownloadButton, Page, SaveBar } from '@/components/admin-ui';
import { AreaField, DemoField, FileField, SelectField, SwitchField, TextField, VerificationFields } from '@/components/fields';
import { Failed, Loading } from '@/components/states';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { api, useApi } from '@/lib/api';
import { fillForm, useAction, useForm } from '@/lib/form';

type LicenceNumber = { type: string; number: string };
const blank = { numbers: [{ type: LICENCE_TYPES[0], number: '' }, { type: LICENCE_TYPES[1], number: '' }] as LicenceNumber[], licenceHolder: '', premisesAddress: '', issuingAuthority: '', issueDate: '', validUntil: '', isPublished: true, documentId: null as string | null, showDocument: false, isDemo: false, verification: 'OWNER_SUBMITTED', verificationSource: '', verificationReference: '', verifiedOn: '' };

export function LicenceAdmin() {
  const { data, error, refetch } = useApi<Record<string, any> | null>('/admin/licence');
  return (
    <Page title="Licence Details" description="Your pharmacy’s drug licence, as visitors see it." actions={data && <DownloadButton path="/admin/reports/licence.pdf">Licence PDF</DownloadButton>}>
      {error ? <Failed error={error} retry={refetch} /> : data === undefined ? <Loading /> : <LicenceForm key={data ? 'saved' : 'new'} data={data} />}
    </Page>
  );
}

function LicenceForm({ data }: { data: Record<string, any> | null }) {
  const { refresh } = useAction();
  const form = useForm(licenceSchema, fillForm(blank, data, ['issueDate', 'validUntil', 'verifiedOn'], ['documentId']));
  const f = form.field;
  const { numbers } = form.values;
  const setNumber = (i: number, change: Partial<LicenceNumber>) => form.set({ numbers: numbers.map((n, at) => (at === i ? { ...n, ...change } : n)) });
  const cell = (i: number, key: keyof LicenceNumber) => ({ id: i || key !== 'number' ? `f-numbers-${i}-${key}` : 'f-numbers', value: numbers[i]![key], onChange: (v: string) => setNumber(i, { [key]: v }), error: form.errors[`numbers.${i}.${key}`] });
  return (
    <form noValidate onSubmit={form.submit(async (body) => { await api('/admin/licence', { method: 'PUT', body }); await refresh('/admin/licence', '/public/licence', '/public/site', '/admin/launch', '/admin/dashboard'); }, 'Licence saved. The website is updated.')}>
      <div className="space-y-5">
        {data?.isDemo && <DemoField field={f('isDemo')} />}
        <Card>
          <CardHeader title="Licence numbers" description="Many retail stores hold both Form 20 and Form 21. Enter every number printed on your licence." />
          <div className="space-y-5 p-5">
            {numbers.map((_, i) => (
              <div key={i} className="grid items-start gap-3 sm:grid-cols-[1.4fr_1fr_auto]">
                <SelectField label="Licence type" field={cell(i, 'type')} options={[...new Set([...LICENCE_TYPES, numbers[i]!.type])]} />
                <TextField label="Licence number" field={cell(i, 'number')} />
                <Button variant="ghost" size="icon" className="sm:mt-7" disabled={numbers.length === 1} onClick={() => form.set({ numbers: numbers.filter((_, at) => at !== i) })}><Trash2 /><span className="sr-only">Remove licence number {i + 1}</span></Button>
              </div>
            ))}
            {form.errors.numbers && <p className="text-sm text-destructive">{form.errors.numbers}</p>}
            {numbers.length < 6 && <Button variant="outline" size="sm" onClick={() => form.set({ numbers: [...numbers, { type: LICENCE_TYPES[0], number: '' }] })}><Plus /> Add another number</Button>}
          </div>
        </Card>
        <Card>
          <CardHeader title="Details" />
          <div className="grid gap-5 p-5 md:grid-cols-2">
            <TextField label="Licence holder" field={f('licenceHolder')} />
            <TextField label="Issuing authority" optional field={f('issuingAuthority')} />
            <AreaField label="Licensed premises address" rows={2} field={f('premisesAddress')} hint="Exactly as printed on the licence." className="md:col-span-2" />
            <TextField label="Issue date" optional type="date" field={f('issueDate')} />
            <TextField label="Valid or retained until" optional type="date" field={f('validUntil')} />
          </div>
        </Card>
        <Card>
          <CardHeader title="What visitors see" />
          <div className="space-y-6 p-5">
            <SwitchField label="Show the licence on the website" field={f('isPublished')} />
            <FileField kind="DRUG_LICENCE" label="Licence copy" field={f('documentId')} />
            <SwitchField label="Let visitors open the licence copy" field={f('showDocument')} hint="Cover signatures, Aadhaar numbers and personal phone numbers in the PDF first. Turned off, only you can open it." />
            <VerificationFields form={form} />
          </div>
        </Card>
      </div>
      <SaveBar show={form.dirty} busy={form.busy} />
    </form>
  );
}
