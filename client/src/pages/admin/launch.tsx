import { Circle, CircleCheck } from 'lucide-react';
import { toast } from 'sonner';
import { Link } from 'react-router-dom';
import { launchRecordSchema } from '@shared/schemas.ts';
import type { Launch as State, Site } from '@shared/types.ts';
import { Notice, Page } from '@/components/admin-ui';
import { TextField } from '@/components/fields';
import { Failed, Loading } from '@/components/states';
import { Confirm } from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { api, useApi, useSite } from '@/lib/api';
import { useAction, useForm } from '@/lib/form';
import { addressLines } from '@/lib/site';
import { formatDateTime, plural } from '@/lib/utils';

/** Demo data touches every screen, so everything is refreshed. */
const everything = ['/admin/launch', '/admin/dashboard', '/admin/profile', '/admin/licence', '/admin/pharmacists', '/admin/medicines', '/admin/stock', '/admin/disclosures/preview', '/admin/pricing', '/admin/settings', '/admin/documents', '/public/site', '/public/licence', '/public/pharmacists', '/public/medicines', '/public/medicines/glance', '/public/pricing'];

export function CheckList({ checks }: { checks: State['checks'] }) {
  return (
    <ol className="divide-y">
      {checks.map((c) => {
        const body = (
          <>
            {c.done ? <CircleCheck aria-label="Done" className="mt-0.5 size-5 shrink-0 text-leaf-600" /> : <Circle aria-label="To do" className="mt-0.5 size-5 shrink-0 text-muted-foreground" />}
            <span className="min-w-0"><span className={c.done ? 'block text-muted-foreground' : 'block font-medium text-navy-900'}>{c.label}</span>{!c.done && <span className="block text-sm text-muted-foreground">{c.help}</span>}</span>
          </>
        );
        const className = 'flex gap-3 px-5 py-3.5 hover:bg-accent';
        return <li key={c.id}>{c.to.startsWith('#') ? <a href={c.to} className={className}>{body}</a> : <Link to={c.to} className={className}>{body}</Link>}</li>;
      })}
    </ol>
  );
}

export function Launch() {
  const { data, error, refetch } = useApi<State>('/admin/launch');
  const { run, busy } = useAction();
  if (!data) return <Page title="Go Live">{error ? <Failed error={error} retry={refetch} /> : <Loading />}</Page>;
  const left = data.checks.filter((c) => c.required && !c.done).length;
  const { demo } = data;
  const counts = [demo.licence && 'the licence', demo.pharmacists && plural(demo.pharmacists, 'pharmacist'), demo.medicines && plural(demo.medicines, 'medicine'), demo.prices && plural(demo.prices, 'price')].filter(Boolean) as string[];
  const go = (live: boolean) => run(() => api('/admin/launch', { method: 'POST', body: { live } }), live ? 'Your website is live' : 'The website is back in preview', ...everything);
  return (
    <Page title="Go Live" description={data.live ? undefined : 'Until you finish these steps, visitors see a warning on every page and search engines are told to stay away.'}>
      <div className="space-y-5">
        {data.live && (
          <Notice tone="green" action={<Confirm title="Return the website to preview?" description="Every page gets a “not live” warning and search engines are asked to drop it. Your data stays as it is." action="Return to preview" onConfirm={() => go(false)}><Button variant="outline" size="sm" disabled={busy}>Return to preview</Button></Confirm>}>
            <strong className="font-semibold">Your website is live</strong> since {formatDateTime(data.launchedAt)}.
          </Notice>
        )}
        {counts.length > 0 && (
          <Card>
            <CardHeader title="Start here: remove the demo data" />
            <div className="flex flex-wrap items-center justify-between gap-4 p-5">
              <p className="max-w-xl text-sm">Deletes {counts.length > 1 ? `${counts.slice(0, -1).join(', ')} and ${counts.at(-1)}` : counts[0]} that came with the website, and their files. Anything you added yourself stays.</p>
              <Confirm title="Remove all demo data?" description="The made-up licence, pharmacist, medicines and prices are deleted for good. Nothing you added is touched." action="Remove demo data" onConfirm={() => run(() => api('/admin/demo-data', { method: 'DELETE' }), 'Demo data removed. Now add your own.', ...everything)}><Button variant="destructive" disabled={busy}>Remove all demo data</Button></Confirm>
            </div>
          </Card>
        )}
        <Card>
          <CardHeader title="Steps" description={left ? `${plural(left, 'step')} left` : 'All done'} />
          <CheckList checks={data.checks} />
          {!data.live && (
            <div className="flex flex-wrap items-center justify-between gap-4 border-t px-5 py-4">
              <p className="max-w-xl text-sm text-muted-foreground">{left ? 'The button opens when every step is done.' : 'Look through your website once more. Going live removes the warning and lets search engines list it.'}</p>
              <Confirm destructive={false} title="Go live now?" description="The warning disappears and people will rely on these details. You confirm that the licence, pharmacist and stock shown are genuine." action="Go live" onConfirm={() => go(true)}><Button variant="green" size="lg" disabled={!!left || busy}>Go live</Button></Confirm>
            </div>
          )}
        </Card>
        <Record key={JSON.stringify(data.record)} state={data} />
      </div>
    </Page>
  );
}

function Record({ state }: { state: State }) {
  const { data: site } = useSite();
  const { refresh } = useAction();
  const { record } = state;
  const form = useForm(launchRecordSchema, { ...record, orderCheckedOn: record.orderCheckedOn ?? '', confirmedOn: record.confirmedOn ?? '' });
  const f = form.field;
  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success('Letter copied. Paste it into an email or a document.');
    } catch {
      toast.error('Your browser blocked copying. Allow clipboard access, then try again.');
    }
  };
  return (
    <Card>
      <span id="record" className="block scroll-mt-24" />
      <CardHeader title="The UP FSDA order" description="This website cannot check these for you. It keeps your record of who checked and when." />
      <div className="grid gap-x-10 gap-y-6 p-5 lg:grid-cols-2">
        <div className="text-sm">
          <p>An online copy of order no. 838, dated 1 October 2026, asks every retail pharmacy to:</p>
          <ul className="mt-3 list-disc space-y-1.5 pl-5">
            <li>show its name, licence number, licence holder and licensed address</li>
            <li>show its pharmacist’s name, registration number and photograph</li>
            <li>show stock details, updated every week</li>
            <li>display the website address at the counter, and offer it by QR code or app</li>
          </ul>
          <p className="mt-3 text-muted-foreground">Price lists (PTR and PTC) are asked of hospital pharmacies only. That copy did not come from the department’s own website, so compare it with the one your Drug Inspector gives you.</p>
        </div>
        <div className="text-sm">
          <p>The order does not say how a website gets approved. Write to your Drug Inspector, give them the address, and keep the reply.</p>
          {site && (
            <div className="mt-4 flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={() => copy(letter(site, state.siteUrl, 'en'))}>Copy letter in English</Button>
              <Button variant="outline" size="sm" onClick={() => copy(letter(site, state.siteUrl, 'hi'))}>Copy letter in Hindi</Button>
            </div>
          )}
        </div>
      </div>
      <form noValidate className="grid gap-x-10 gap-y-8 border-t p-5 lg:grid-cols-2" onSubmit={form.submit(async (body) => { await api('/admin/launch/record', { method: 'PUT', body }); await refresh('/admin/launch', '/admin/dashboard'); }, 'Record saved')}>
        <fieldset className="space-y-5">
          <legend className="mb-4 font-medium text-navy-900">The signed order</legend>
          <TextField label="Order number and date" field={f('orderReference')} placeholder="As printed on your copy" />
          <TextField label="Where your copy came from" field={f('orderSource')} placeholder="For example, Drug Inspector’s office, Lucknow" />
          <TextField label="Date you read it" type="date" field={f('orderCheckedOn')} />
        </fieldset>
        <fieldset className="space-y-5">
          <legend className="mb-4 font-medium text-navy-900">The confirmation</legend>
          <TextField label="Confirmed by" field={f('confirmedBy')} placeholder="Name and post" />
          <TextField label="Letter number or email date" field={f('confirmationReference')} />
          <TextField label="Date of confirmation" type="date" field={f('confirmedOn')} />
        </fieldset>
        <div className="lg:col-span-2"><Button type="submit" disabled={form.busy || !form.dirty}>{form.busy ? 'Saving' : 'Save record'}</Button></div>
      </form>
    </Card>
  );
}

function letter(site: Site, url: string, language: 'en' | 'hi') {
  const address = addressLines(site).join(', ');
  return language === 'en'
    ? `To: The Drug Inspector, ${site.address.district}
Subject: Confirmation of our pharmacy website

We have made a public website for our retail pharmacy, as directed by the Commissioner, Food Safety and Drug Administration, Uttar Pradesh.

Pharmacy: ${site.name}
Address: ${address}
Website: ${url}

The website shows our licence details, our registered pharmacist’s name, registration number and photograph, and our stock, updated every week. We will display the address and a QR code at our counter.

Please:
1. Give us a signed copy of the order that applies to us.
2. Confirm in writing whether this address and format are acceptable, or tell us what to change.
3. Tell us whether we must also publish stock quantities or prices.

${site.ownerName}
${site.phone}`
    : `सेवा में: औषधि निरीक्षक, ${site.address.district}
विषय: हमारी फार्मेसी की वेबसाइट की पुष्टि

आयुक्त, खाद्य सुरक्षा एवं औषधि प्रशासन, उत्तर प्रदेश के निर्देश के अनुसार हमने अपनी रिटेल फार्मेसी की सार्वजनिक वेबसाइट बनाई है।

फार्मेसी: ${site.name}
पता: ${address}
वेबसाइट: ${url}

वेबसाइट पर हमारे लाइसेंस का विवरण, पंजीकृत फार्मासिस्ट का नाम, रजिस्ट्रेशन संख्या और फोटो, तथा हर सप्ताह अपडेट होने वाला स्टॉक दिखाया गया है। हम वेबसाइट का पता और QR कोड अपने काउंटर पर लगाएंगे।

कृपया:
1. हम पर लागू आदेश की हस्ताक्षरित प्रति उपलब्ध कराएं।
2. लिखित रूप में बताएं कि यह पता और प्रारूप स्वीकार्य है या नहीं, अथवा क्या बदलना है।
3. बताएं कि क्या हमें स्टॉक की मात्रा या मूल्य भी प्रकाशित करने हैं।

${site.ownerName}
${site.phone}`;
}
