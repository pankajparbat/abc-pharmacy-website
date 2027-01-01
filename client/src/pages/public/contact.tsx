import { Mail, MapPin, MessageCircle, Phone } from 'lucide-react';
import { PageHead } from '@/components/site-layout';
import { DemoTag } from '@/components/status';
import { Button } from '@/components/ui/button';
import { addressLines, openState, tel, usePublicSite, useTitle, whatsappLink } from '@/lib/site';
import { Hours } from './home';

export function Contact() {
  const site = usePublicSite();
  useTitle('Contact and opening hours', site.name);
  const state = openState(site.openingHours);
  const rows = [
    { icon: Phone, label: 'Phone', text: site.phone, href: tel(site.phone) },
    ...(site.whatsapp ? [{ icon: MessageCircle, label: 'WhatsApp', text: site.whatsapp, href: whatsappLink(site.whatsapp) }] : []),
    { icon: Mail, label: 'Email', text: site.email, href: `mailto:${site.email}` },
  ];
  return (
    <>
      <PageHead title="Contact us">{state.open ? 'We are open now.' : 'We are closed now.'} {state.text}.</PageHead>
      <div className="wrap grid gap-14 py-14 md:py-20 lg:grid-cols-2">
        <div>
          {site.isDemo && <DemoTag className="mb-4" />}
          <ul className="divide-y border-y">
            {rows.map(({ icon: Icon, label, text, href }) => (
              <li key={label}>
                <a href={href} className="group flex items-center gap-4 py-5" {...(href.startsWith('https') ? { target: '_blank', rel: 'noreferrer' } : {})}>
                  <Icon aria-hidden className="size-5 shrink-0 text-leaf-600" />
                  <span className="min-w-0"><span className="block text-sm text-muted-foreground">{label}</span><span className="block text-lg font-medium break-words text-navy-900 group-hover:underline">{text}</span></span>
                </a>
              </li>
            ))}
            <li className="flex gap-4 py-5">
              <MapPin aria-hidden className="mt-1 size-5 shrink-0 text-leaf-600" />
              <address className="not-italic">
                <span className="block text-sm text-muted-foreground">Address</span>
                {addressLines(site).map((l) => <span key={l} className="block text-lg">{l}</span>)}
                {site.mapUrl && <Button asChild variant="outline" className="mt-4"><a href={site.mapUrl} target="_blank" rel="noreferrer">Get directions</a></Button>}
              </address>
            </li>
          </ul>
          <p className="mt-6 text-sm text-muted-foreground">Please do not send prescriptions or health details by email or WhatsApp. Bring them to the counter.</p>
        </div>
        <div><h2 className="text-xl">Opening hours</h2><div className="mt-4"><Hours /></div></div>
      </div>
    </>
  );
}
