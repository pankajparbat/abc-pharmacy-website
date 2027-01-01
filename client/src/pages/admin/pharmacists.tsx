import { Plus } from 'lucide-react';
import { useState } from 'react';
import { pharmacistSchema } from '@shared/schemas.ts';
import { DownloadButton, Page } from '@/components/admin-ui';
import { DemoField, FileField, SwitchField, TextField, VerificationFields } from '@/components/fields';
import { Portrait } from '@/components/portrait';
import { RecordSheet } from '@/components/record-sheet';
import { Facts } from '@/components/site-layout';
import { Empty, Failed, Loading } from '@/components/states';
import { Confirm } from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { api, useApi } from '@/lib/api';
import { useAction } from '@/lib/form';
import { DemoTag } from '@/components/status';
import { fillForm } from '@/lib/form';
import { formatDate } from '@/lib/utils';

type Row = Record<string, any> & { id: number };
const statusText = (r: Row) => (r.verification === 'INDEPENDENTLY_CHECKED' ? `Checked against ${r.verificationSource} on ${formatDate(r.verifiedOn)}` : 'Submitted by the pharmacy');
const blank = { fullName: '', registrationNumber: '', council: 'Uttar Pradesh Pharmacy Council', qualification: '', dutyHours: '', registrationValidTo: '', isPublished: false, consentRecordedOn: '', isDemo: false, photoId: null as string | null, registrationDocId: null as string | null, verification: 'OWNER_SUBMITTED', verificationSource: '', verificationReference: '', verifiedOn: '' };

export function PharmacistsAdmin() {
  const { data, error, refetch } = useApi<Row[]>('/admin/pharmacists');
  const [editing, setEditing] = useState<Row | 'new' | null>(null);
  const { run } = useAction();
  const row = editing === 'new' ? null : editing;
  return (
    <Page title="Pharmacist Details" description="The registered pharmacist shown to visitors. Certificates you upload stay private." actions={<><DownloadButton path="/admin/reports/pharmacists.pdf">Pharmacist PDF</DownloadButton><Button variant="green" onClick={() => setEditing('new')}><Plus /> Add pharmacist</Button></>}>
      {error ? <Failed error={error} retry={refetch} /> : !data ? <Loading /> : !data.length ? <Card><Empty title="No pharmacist yet">Add your registered pharmacist.</Empty></Card> : (
        <div className="space-y-5">
          {data.map((p) => (
            <Card key={p.id}>
              <CardHeader title={p.fullName} description={p.qualification}>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" onClick={() => setEditing(p)}>Edit</Button>
                  <Confirm title={`Delete ${p.fullName}?`} description="They are removed from the website and from your records. To only hide them, edit the entry and turn off “Show on website”." action="Delete pharmacist" onConfirm={() => run(() => api(`/admin/pharmacists/${p.id}`, { method: 'DELETE' }), 'Pharmacist deleted', '/admin/pharmacists', '/public/pharmacists', '/public/site', '/admin/launch', '/admin/dashboard')}>
                    <Button variant="ghost" size="sm" className="text-destructive">Delete</Button>
                  </Confirm>
                </div>
              </CardHeader>
              <div className="grid gap-6 p-5 sm:grid-cols-[8rem_1fr]">
                <Portrait className="w-32" person={{ fullName: p.fullName, photoUrl: p.photoId && `/api/admin/documents/${p.photoId}/file` }} />
                <Facts className="border-0 text-sm" rows={[
                  ['Record type', p.isDemo && <DemoTag />],
                  ['Registration number', p.registrationNumber], ['State Pharmacy Council', p.council], ['Duty hours', p.dutyHours],
                  ['Registration valid until', p.registrationValidTo && `${formatDate(p.registrationValidTo)}${p.verification === 'OWNER_SUBMITTED' ? ' (hidden from visitors until checked)' : ''}`],
                  ['Information status', statusText(p)], ['Consent recorded', formatDate(p.consentRecordedOn) || 'No'], ['On the website', p.isPublished ? 'Shown' : 'Hidden'],
                  ['Certificate', p.registrationDoc ? `${p.registrationDoc.originalName} (private)` : 'Not uploaded'],
                ]} />
              </div>
            </Card>
          ))}
        </div>
      )}
      {editing && (
        <RecordSheet title={row ? 'Edit pharmacist' : 'Add pharmacist'} schema={pharmacistSchema} path="/admin/pharmacists" id={row?.id} refresh={['/admin/pharmacists', '/public/pharmacists', '/public/site', '/admin/launch', '/admin/dashboard']} done="Pharmacist saved" onClose={() => setEditing(null)} initial={fillForm(blank, row, ['registrationValidTo', 'consentRecordedOn', 'verifiedOn'], ['photoId', 'registrationDocId'])}>
          {(form) => (
            <>
              {row?.isDemo && <DemoField field={form.field('isDemo')} />}
              <FileField kind="PHARMACIST_PHOTO" image label="Photograph" field={form.field('photoId')} />
              <TextField label="Full name" field={form.field('fullName')} hint="As on the registration certificate." />
              <TextField label="Registration number" field={form.field('registrationNumber')} />
              <TextField label="State Pharmacy Council" field={form.field('council')} />
              <TextField label="Qualification" field={form.field('qualification')} placeholder="For example, D.Pharm or B.Pharm" />
              <TextField label="Duty hours" optional field={form.field('dutyHours')} />
              <TextField label="Registration valid until" optional type="date" field={form.field('registrationValidTo')} hint="Visitors see this only after the details are marked as checked below." />
              <FileField kind="PHARMACIST_REGISTRATION" label="Registration certificate" field={form.field('registrationDocId')} hint="Private: only you can open it. PDF, JPG or PNG, up to 10 MB." />
              <VerificationFields form={form} />
              <TextField label="Consent recorded on" type="date" field={form.field('consentRecordedOn')} hint="The day the pharmacist agreed to their name, photograph and registration number being public. Keep the signed consent." />
              <SwitchField label="Show on website" field={form.field('isPublished')} />
            </>
          )}
        </RecordSheet>
      )}
    </Page>
  );
}
