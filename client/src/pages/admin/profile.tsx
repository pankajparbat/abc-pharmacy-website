import { DAYS, profileSchema, type OpeningHours } from '@shared/schemas.ts';
import { DownloadButton, Page, SaveBar } from '@/components/admin-ui';
import { AreaField, DemoField, FileField, SelectField, TextField } from '@/components/fields';
import { Failed, Loading } from '@/components/states';
import { Card, CardHeader } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { api, useApi } from '@/lib/api';
import { useAction, useForm } from '@/lib/form';

const keys = ['name', 'tagline', 'about', 'type', 'hospitalName', 'ownerName', 'establishedYear', 'addressLine1', 'addressLine2', 'city', 'district', 'state', 'pincode', 'phone', 'whatsapp', 'email', 'mapUrl', 'openingHours', 'logoId', 'isDemo'] as const;

export function Profile() {
  const { data, error, refetch } = useApi<Record<string, any>>('/admin/profile');
  return (
    <Page title="Pharmacy Profile" description="Your name, address and hours, as shown across the website and on reports." actions={<DownloadButton path="/admin/reports/profile.pdf">Profile PDF</DownloadButton>}>
      {error ? <Failed error={error} retry={refetch} /> : data ? <ProfileForm data={data} /> : <Loading />}
    </Page>
  );
}

function ProfileForm({ data }: { data: Record<string, any> }) {
  const { refresh } = useAction();
  const form = useForm(profileSchema, { ...Object.fromEntries(keys.map((k) => [k, data[k] ?? (k === 'logoId' ? null : '')])) } as Record<(typeof keys)[number], any>);
  const hours = form.values.openingHours as OpeningHours;
  const setDay = (day: number, change: Partial<OpeningHours[number]>) => form.set({ openingHours: hours.map((h) => (h.day === day ? { ...h, ...change } : h)) });
  const f = form.field;
  return (
    <form noValidate onSubmit={form.submit(async (body) => { await api('/admin/profile', { method: 'PUT', body }); await refresh('/admin/profile', '/public/site', '/admin/launch', '/admin/dashboard'); }, 'Profile saved. The website is updated.')}>
      <div className="space-y-5">
        {data.isDemo && <DemoField field={f('isDemo')} />}
        <Card>
          <CardHeader title="Identity" />
          <div className="grid gap-5 p-5 md:grid-cols-2">
            <TextField label="Pharmacy name" field={f('name')} />
            <TextField label="Owner’s name" optional field={f('ownerName')} hint="Shown on the About page." />
            <TextField label="Short description" optional field={f('tagline')} className="md:col-span-2" />
            <SelectField label="Pharmacy type" field={f('type')} options={[{ value: 'RETAIL', label: 'Retail pharmacy' }, { value: 'HOSPITAL', label: 'Hospital or in-patient pharmacy' }]} />
            {form.values.type === 'HOSPITAL' ? <TextField label="Hospital name" field={f('hospitalName')} /> : <TextField label="Year established" optional inputMode="numeric" field={f('establishedYear')} />}
            <FileField kind="LOGO" image label="Logo" field={f('logoId')} className="md:col-span-2" />
            <AreaField label="About the pharmacy" optional rows={7} field={f('about')} hint="Leave a blank line between paragraphs." className="md:col-span-2" />
          </div>
        </Card>
        <Card>
          <CardHeader title="Contact and address" />
          <div className="grid gap-5 p-5 md:grid-cols-2">
            <TextField label="Phone" type="tel" field={f('phone')} />
            <TextField label="WhatsApp" optional type="tel" field={f('whatsapp')} hint="Include the country code, such as +91." />
            <TextField label="Email" type="email" field={f('email')} />
            <TextField label="Map link" optional type="url" field={f('mapUrl')} hint="Paste the share link from Google Maps." />
            <TextField label="Address" field={f('addressLine1')} />
            <TextField label="Area" optional field={f('addressLine2')} />
            <TextField label="City" field={f('city')} />
            <TextField label="District" field={f('district')} />
            <TextField label="State" field={f('state')} />
            <TextField label="PIN code" inputMode="numeric" field={f('pincode')} />
          </div>
        </Card>
        <Card>
          <CardHeader title="Opening hours" />
          <ul className="divide-y px-5">
            {[1, 2, 3, 4, 5, 6, 0].map((d) => {
              const h = hours[d]!;
              const error = Object.entries(form.errors).find(([k]) => k.startsWith(`openingHours.${d}`))?.[1];
              return (
                <li key={d} className="grid items-center gap-x-6 gap-y-2 py-3 sm:grid-cols-[8rem_7rem_1fr]">
                  <span className="text-sm font-medium">{DAYS[d]}</span>
                  <label className="flex items-center gap-3 text-sm"><Switch checked={!h.closed} onCheckedChange={(v) => setDay(d, { closed: !v })} aria-label={`Open on ${DAYS[d]}`} />{h.closed ? 'Closed' : 'Open'}</label>
                  {!h.closed && (
                    <span className="flex items-center gap-2 text-sm">
                      <Input type="time" className="w-36" aria-label={`${DAYS[d]} opening time`} value={h.open} onChange={(e) => setDay(d, { open: e.target.value })} /> to
                      <Input type="time" className="w-36" aria-label={`${DAYS[d]} closing time`} value={h.close} onChange={(e) => setDay(d, { close: e.target.value })} />
                    </span>
                  )}
                  {error && <p className="text-sm text-destructive sm:col-span-3">{error}</p>}
                </li>
              );
            })}
          </ul>
        </Card>
      </div>
      <SaveBar show={form.dirty} busy={form.busy} />
    </form>
  );
}
