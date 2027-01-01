import { ArrowRight, Clock, MapPin, Search } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { DAYS } from '@shared/constants.ts';
import type { PublicLicence, PublicPharmacist } from '@shared/types.ts';
import { Blister } from '@/components/blister';
import { Portrait } from '@/components/portrait';
import { DemoTag } from '@/components/status';
import { Button } from '@/components/ui/button';
import { useApi } from '@/lib/api';
import { addressLines, openState, usePublicSite, useTitle } from '@/lib/site';
import { clock, cn, formatDate, relativeDay } from '@/lib/utils';

export function Home() {
  const site = usePublicSite();
  useTitle('', `${site.name}, ${site.address.city}`);
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const { data: licence } = useApi<PublicLicence | null>('/public/licence');
  const { data: pharmacists } = useApi<PublicPharmacist[]>('/public/pharmacists');
  const { data: stock } = useApi<{ categories: string[] }>('/public/medicines');
  const state = openState(site.openingHours);
  const { disclosure } = site;

  return (
    <>
      <section className="bg-navy-900">
        <div className="wrap grid items-center gap-x-16 gap-y-12 py-14 md:py-20 lg:grid-cols-[1.1fr_1fr]">
          <div>
            <h1 className="text-4xl tracking-tight text-white sm:text-5xl lg:text-[3.5rem] lg:leading-[1.08]">{site.heroHeading}</h1>
            <p className="mt-5 max-w-xl text-lg text-navy-100">{site.heroText}</p>
            <form
              role="search"
              className="mt-8 flex max-w-xl gap-2 rounded-lg bg-white p-2 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-leaf-400"
              onSubmit={(e) => {
                e.preventDefault();
                navigate(q.trim() ? `/medicines?q=${encodeURIComponent(q.trim())}` : '/medicines');
              }}
            >
              <label className="flex min-w-0 flex-1 items-center gap-3 pl-3">
                <Search aria-hidden className="size-5 shrink-0 text-muted-foreground" />
                <span className="sr-only">Medicine, brand or generic name</span>
                <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Medicine, brand or generic name" className="h-11 w-full min-w-0 bg-transparent outline-none placeholder:text-muted-foreground" />
              </label>
              <Button type="submit" variant="green" size="lg" className="h-11 px-5">Search</Button>
            </form>
            {disclosure.publishedAt && (
              <p className="mt-4 text-sm text-navy-200">
                {site.notice === 'demo' && <DemoTag className="mr-2" />}
                Stock published {relativeDay(disclosure.publishedAt)}, on {formatDate(disclosure.publishedAt)}. Call before a long trip, as stock can change during the week.
              </p>
            )}
          </div>
          <Blister counts={disclosure.counts} />
        </div>
      </section>

      <section className="wrap grid gap-12 py-16 md:py-24 lg:grid-cols-[1fr_1.6fr]">
        <div>
          <h2 className="text-2xl tracking-tight md:text-3xl">Who runs this pharmacy</h2>
          <p className="mt-4 text-muted-foreground">Our drug licence and registered pharmacist are listed here so you can check them against the original records.</p>
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <Link to="/licence" className="group flex flex-col rounded-lg border p-6 transition-colors hover:border-navy-200">
            <h3 className="flex flex-wrap items-center justify-between gap-2 text-base">Drug licence {licence?.isDemo && <DemoTag />}</h3>
            <ul className="mt-4 space-y-3">
              {licence?.numbers.map((n) => (
                <li key={n.type + n.number}>
                  <span className="block font-mono font-medium break-words text-navy-900">{n.number}</span>
                  <span className="text-sm text-muted-foreground">{n.type.split(':')[0]}</span>
                </li>
              ))}
              {licence === null && <li className="text-muted-foreground">Not published yet.</li>}
            </ul>
            <span className="mt-auto flex items-center gap-1.5 pt-6 text-sm font-medium text-leaf-600">Licence details <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" /></span>
          </Link>
          <Link to="/pharmacist" className="group flex flex-col rounded-lg border p-6 transition-colors hover:border-navy-200">
            <h3 className="flex flex-wrap items-center justify-between gap-2 text-base">Registered pharmacist {pharmacists?.[0]?.isDemo && <DemoTag />}</h3>
            {pharmacists?.[0] ? (
              <div className="mt-4 flex gap-4">
                <Portrait person={pharmacists[0]} className="w-20" />
                <div className="min-w-0">
                  <p className="font-medium text-navy-900">{pharmacists[0].fullName}</p>
                  <p className="text-sm text-muted-foreground">{pharmacists[0].qualification}</p>
                  <p className="mt-1 font-mono text-sm break-words">{pharmacists[0].registrationNumber}</p>
                </div>
              </div>
            ) : (
              pharmacists && <p className="mt-4 text-muted-foreground">Not published yet.</p>
            )}
            <span className="mt-auto flex items-center gap-1.5 pt-6 text-sm font-medium text-leaf-600">Pharmacist details <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" /></span>
          </Link>
        </div>
      </section>

      {!!stock?.categories.length && (
        <section className="border-y bg-surface">
          <div className="wrap py-16 md:py-20">
            <h2 className="text-2xl tracking-tight md:text-3xl">Browse the stock by use</h2>
            <ul className="mt-8 grid gap-x-10 sm:grid-cols-2 lg:grid-cols-3">
              {stock.categories.map((c) => (
                <li key={c} className="border-b">
                  <Link to={`/medicines?category=${encodeURIComponent(c)}`} className="group flex items-center justify-between py-4 font-medium text-navy-900 hover:text-leaf-600">
                    {c} <ArrowRight aria-hidden className="size-4 text-muted-foreground transition-transform group-hover:translate-x-1 group-hover:text-leaf-600" />
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      <section className="wrap grid gap-12 py-16 md:py-24 lg:grid-cols-2">
        <div>
          <h2 className="text-2xl tracking-tight md:text-3xl">Visit the store</h2>
          {site.isDemo && <DemoTag className="mt-4" />}
          <address className="mt-6 flex gap-3 not-italic">
            <MapPin aria-hidden className="mt-1 size-5 shrink-0 text-leaf-600" />
            <span>{addressLines(site).map((l) => <span key={l} className="block">{l}</span>)}</span>
          </address>
          <p className="mt-4 flex gap-3">
            <Clock aria-hidden className="mt-1 size-5 shrink-0 text-leaf-600" />
            <span><strong className="font-medium">{state.open ? 'Open now' : 'Closed now'}.</strong> {state.text}.</span>
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            {site.mapUrl && <Button asChild size="lg"><a href={site.mapUrl} target="_blank" rel="noreferrer">Get directions</a></Button>}
            <Button asChild size="lg" variant="outline"><Link to="/contact">Contact us</Link></Button>
          </div>
        </div>
        <Hours />
      </section>
    </>
  );
}

export function Hours() {
  const { openingHours } = usePublicSite();
  const today = openState(openingHours).day;
  return (
    <table className="w-full self-start text-left">
      <caption className="sr-only">Opening hours</caption>
      <tbody>
        {[1, 2, 3, 4, 5, 6, 0].map((d) => {
          const h = openingHours[d]!;
          return (
            <tr key={d} className={cn('border-b', d === today && 'font-medium text-navy-900')}>
              <th scope="row" className="py-3 font-[inherit]">{DAYS[d]}{d === today && <span className="ml-2 text-sm text-leaf-600">Today</span>}</th>
              <td className="py-3 text-right tabular-nums">{h.closed ? 'Closed' : `${clock(h.open)} to ${clock(h.close)}`}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
