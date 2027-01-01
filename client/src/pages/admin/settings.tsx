import { useState } from 'react';
import { changePasswordSchema, DOCUMENT_KINDS, settingsSchema, type DocumentKind } from '@shared/schemas.ts';
import { Notice, Page, SaveBar } from '@/components/admin-ui';
import { AreaField, SwitchField, TextField } from '@/components/fields';
import { Empty, Failed, Loading } from '@/components/states';
import { Confirm } from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { Table, Td, Th, Tr } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { api, useApi } from '@/lib/api';
import { dateInput, useAction, useForm } from '@/lib/form';
import { formatDateTime } from '@/lib/utils';

const keys = ['siteUrl', 'heroHeading', 'heroText', 'announcement', 'metaDescription', 'showQuantities', 'pricingEnabled', 'disclosureIntervalDays', 'disclosureTime', 'reminderLeadHours', 'reminderEmail', 'privacyContactName', 'privacyContactEmail', 'privacyUpdatedOn'] as const;
type Values = Record<(typeof keys)[number], any>;
const tabOf: Partial<Record<string, string>> = { disclosureIntervalDays: 'disclosure', disclosureTime: 'disclosure', reminderLeadHours: 'disclosure', reminderEmail: 'disclosure', privacyContactName: 'privacy', privacyContactEmail: 'privacy', privacyUpdatedOn: 'privacy' };

export function Settings() {
  const { data, error, refetch } = useApi<Values & { emailConfigured: boolean }>('/admin/settings');
  return <Page title="Website Settings">{error ? <Failed error={error} retry={refetch} /> : data ? <SettingsTabs key={String(data.pricingEnabled)} data={data} /> : <Loading />}</Page>;
}

function SettingsTabs({ data }: { data: Values & { emailConfigured: boolean } }) {
  const [tab, setTab] = useState('website');
  const { refresh } = useAction();
  const form = useForm<Values>(settingsSchema, { ...(Object.fromEntries(keys.map((k) => [k, data[k] ?? ''])) as Values), privacyUpdatedOn: dateInput(data.privacyUpdatedOn) });
  const f = form.field;
  const save = async () => {
    const check = settingsSchema.safeParse(form.values);
    // Opens the tab that holds the first problem, so the message is never hidden.
    if (!check.success) setTab(tabOf[String(check.error.issues[0]!.path[0])] ?? 'website');
    await form.submit(async (body) => { await api('/admin/settings', { method: 'PUT', body }); await refresh('/admin/settings', '/public/site', '/public/medicines', '/admin/qr', '/admin/dashboard', '/admin/launch'); }, 'Settings saved')();
  };
  return (
    <Tabs value={tab} onValueChange={setTab}>
      <TabsList>
        {[['website', 'Website'], ['disclosure', 'Disclosure reminders'], ['privacy', 'Privacy'], ['files', 'Stored files'], ['password', 'Password']].map(([v, l]) => <TabsTrigger key={v} value={v!}>{l}</TabsTrigger>)}
      </TabsList>
      <TabsContent value="website" className="space-y-5">
        <Card>
          <CardHeader title="Address and stock display" />
          <div className="space-y-6 p-5">
            <TextField label="Website address" type="url" field={f('siteUrl')} hint="A domain you own, such as https://www.abcpharmacy.in. The QR code opens this address." />
            <SwitchField label="Show stock quantities" field={f('showQuantities')} hint="Off: visitors see In Stock, Limited Stock or Out of Stock. On: they also see the number of packs from the published version." />
          </div>
        </Card>
        <Card>
          <CardHeader title="Home page" />
          <div className="space-y-5 p-5">
            <TextField label="Heading" field={f('heroHeading')} />
            <AreaField label="Introduction" rows={2} field={f('heroText')} />
            <TextField label="Announcement" optional field={f('announcement')} hint="A strip across every page, such as a holiday closure." />
            <AreaField label="Search engine description" optional rows={2} field={f('metaDescription')} />
          </div>
        </Card>
      </TabsContent>
      <TabsContent value="disclosure">
        <Card>
          <CardHeader title="Deadline and reminders" description="The due date counts from the last time you published." />
          <div className="grid gap-5 p-5 md:grid-cols-2">
            <TextField label="Publish every (days)" type="number" min={1} max={31} field={f('disclosureIntervalDays')} hint="7 for a weekly disclosure." />
            <TextField label="Due by (Indian time)" type="time" field={f('disclosureTime')} />
            <TextField label="Remind me this many hours before" type="number" min={0} max={168} field={f('reminderLeadHours')} />
            <TextField label="Send reminder emails to" optional type="email" field={f('reminderEmail')} hint="At most one a day, until you publish." />
            {!data.emailConfigured && <div className="md:col-span-2"><Notice>Email sending is not set up on the server, so reminders appear only in this dashboard. Whoever hosts the website can turn it on with the SMTP settings.</Notice></div>}
          </div>
        </Card>
      </TabsContent>
      <TabsContent value="privacy">
        <Card>
          <CardHeader title="Privacy contact" description="Shown in the privacy policy, for people who ask about their personal data." />
          <div className="grid gap-5 p-5 md:grid-cols-2">
            <TextField label="Contact name" optional field={f('privacyContactName')} />
            <TextField label="Contact email" optional type="email" field={f('privacyContactEmail')} hint="If empty, your public email is used." />
            <TextField label="Policy last updated" optional type="date" field={f('privacyUpdatedOn')} />
          </div>
        </Card>
      </TabsContent>
      <TabsContent value="files"><Files /></TabsContent>
      <TabsContent value="password"><Password /></TabsContent>
      <SaveBar show={form.dirty} busy={form.busy} onSave={save} />
    </Tabs>
  );
}

type Doc = { id: string; kind: DocumentKind; originalName: string; sizeBytes: number; createdAt: string; inUse: boolean };
function Files() {
  const { data, error, refetch } = useApi<Doc[]>('/admin/documents');
  const { run } = useAction();
  return (
    <Card className="overflow-hidden">
      <CardHeader title="Stored files" description="Kept in private storage. Delete old copies you no longer need." />
      {error ? <div className="p-5"><Failed error={error} retry={refetch} /></div> : !data ? <div className="p-5"><Loading /></div> : !data.length ? <Empty title="No files yet">Upload them from the profile, licence and pharmacist pages.</Empty> : (
        <Table>
          <thead><tr><Th>File</Th><Th>Type</Th><Th>Uploaded</Th><Th>Status</Th><Th><span className="sr-only">Actions</span></Th></tr></thead>
          <tbody>
            {data.map((d) => (
              <Tr key={d.id}>
                <Td className="min-w-44 break-words">{d.originalName}<span className="block text-muted-foreground">{Math.max(1, Math.round(d.sizeBytes / 1024))} KB</span></Td><Td>{DOCUMENT_KINDS[d.kind].label}</Td><Td className="whitespace-nowrap">{formatDateTime(d.createdAt)}</Td><Td>{d.inUse ? 'In use' : 'Not used'}</Td>
                <Td className="py-2.5 text-right whitespace-nowrap">
                  <Button asChild variant="outline" size="sm"><a href={`/api/admin/documents/${d.id}/file`} target="_blank" rel="noreferrer">View</a></Button>
                  {!d.inUse && <Confirm title={`Delete ${d.originalName}?`} description="The file is permanently deleted. This cannot be undone." action="Delete file" onConfirm={() => run(() => api(`/admin/documents/${d.id}`, { method: 'DELETE' }), 'File deleted', '/admin/documents')}><Button variant="ghost" size="sm" className="text-destructive">Delete</Button></Confirm>}
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      )}
    </Card>
  );
}

function Password() {
  const form = useForm(changePasswordSchema, { currentPassword: '', newPassword: '' });
  return (
    <Card>
      <CardHeader title="Change password" description="Other devices are signed out when you change it." />
      <form noValidate className="max-w-md space-y-5 p-5" onSubmit={async (e) => { if (await form.submit((body) => api('/auth/password', { method: 'POST', body }), 'Password changed')(e)) form.set({ currentPassword: '', newPassword: '' }); }}>
        <TextField label="Current password" type="password" autoComplete="current-password" field={form.field('currentPassword')} />
        <TextField label="New password" type="password" autoComplete="new-password" field={form.field('newPassword')} hint="At least 12 characters. A few unrelated words work well." />
        <Button type="submit" disabled={form.busy}>Change password</Button>
      </form>
    </Card>
  );
}
