import { Menu, Phone } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import type { Site } from '@shared/types.ts';
import { useSite } from '@/lib/api';
import { addressLines, tel } from '@/lib/site';
import { cn } from '@/lib/utils';
import { Failed } from './states';
import { DemoTag } from './status';
import { Button } from './ui/button';
import { Dialog, DialogTrigger, SheetContent } from './ui/dialog';

const links = (site: Site) => [
  { to: '/medicines', label: 'Medicine stock' },
  { to: '/licence', label: 'Drug licence' },
  { to: '/pharmacist', label: 'Pharmacist' },
  ...(site.pricingEnabled ? [{ to: '/pricing', label: site.type === 'HOSPITAL' ? 'Hospital pricing' : 'Pricing' }] : []),
  { to: '/about', label: 'About' },
  { to: '/contact', label: 'Contact' },
];

export const Logo = ({ url, name, light }: { url: string | null; name: string; light?: boolean }) => (
  <span className="flex min-w-0 items-center gap-3">
    <img src={url ?? '/favicon.svg'} alt="" width={40} height={40} className="size-10 shrink-0 object-contain" />
    <span className={cn('min-w-0 leading-tight font-semibold', light ? 'text-white' : 'text-navy-900')}>{name}</span>
  </span>
);

export function SiteLayout() {
  const { data: site, error, refetch } = useSite();
  const { pathname } = useLocation();
  const [menu, setMenu] = useState(false);
  useEffect(() => {
    window.scrollTo(0, 0);
    setMenu(false);
  }, [pathname]);

  if (error && !site) return <div className="wrap max-w-xl py-24"><Failed error={error} retry={refetch} /></div>;
  if (!site) return <div role="status" className="min-h-dvh"><span className="sr-only">Loading</span></div>;
  const nav = links(site);

  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main" className="sr-only z-50 rounded-md bg-white px-4 py-2 focus:not-sr-only focus:absolute focus:top-2 focus:left-2">
        Skip to content
      </a>
      {site.notice === 'demo' && (
        <p role="region" aria-label="Website notice" className="bg-destructive px-5 py-2 text-center text-sm text-white">
          <strong className="font-semibold">DEMO DATA.</strong> This is not a real pharmacy. Its licence, pharmacist, stock and prices are made up.
        </p>
      )}
      {site.notice === 'preview' && (
        <p role="region" aria-label="Website notice" className="bg-amber-50 px-5 py-2 text-center text-sm text-amber-700"><strong className="font-semibold">Not live yet.</strong> This website is still being checked. Please do not rely on it.</p>
      )}
      <header className="sticky top-0 z-40 border-b bg-white">
        <div className="wrap flex h-18 items-center justify-between gap-6">
          <Link to="/" aria-label={`${site.name}, home`} className="min-w-0"><Logo url={site.logoUrl} name={site.name} /></Link>
          <nav aria-label="Main" className="hidden items-center gap-1 lg:flex">
            {nav.map((l) => (
              <NavLink key={l.to} to={l.to} className={({ isActive }) => cn('rounded-md px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:text-navy-900', isActive && 'bg-accent text-navy-900')}>
                {l.label}
              </NavLink>
            ))}
            <Button asChild className="ml-3"><a href={tel(site.phone)}><Phone /> Call the store</a></Button>
          </nav>
          <Dialog open={menu} onOpenChange={setMenu}>
            <DialogTrigger asChild>
              <Button variant="outline" size="icon" className="lg:hidden"><Menu /><span className="sr-only">Open menu</span></Button>
            </DialogTrigger>
            <SheetContent title="Menu" className="max-w-xs">
              <nav aria-label="Main" className="flex flex-col p-3">
                {nav.map((l) => (
                  <NavLink key={l.to} to={l.to} className={({ isActive }) => cn('rounded-md px-3 py-3 font-medium text-navy-900', isActive && 'bg-accent')}>{l.label}</NavLink>
                ))}
                <Button asChild size="lg" className="mt-4"><a href={tel(site.phone)}><Phone /> Call {site.phone}</a></Button>
              </nav>
            </SheetContent>
          </Dialog>
        </div>
      </header>
      {site.announcement && <p className="bg-leaf-50 px-5 py-2.5 text-center text-sm text-leaf-700">{site.announcement}</p>}
      <main id="main" className="flex-1"><Outlet context={site} /></main>
      <footer className="bg-navy-950 text-sm text-navy-200">
        <div className="wrap grid gap-10 py-14 md:grid-cols-[1.4fr_1fr_1fr]">
          <div>
            <Logo url={site.logoUrl} name={site.name} light />
            <p className="mt-5 max-w-sm">We publish our stock for information only. Medicines are not sold, ordered or dispensed through this website.</p>
          </div>
          <address className="not-italic">
            {site.isDemo && <DemoTag className="mb-2" />}
            {addressLines(site).map((l) => <span key={l} className="block">{l}</span>)}
            <a className="mt-3 block text-white hover:underline" href={tel(site.phone)}>{site.phone}</a>
            <a className="block break-words text-white hover:underline" href={`mailto:${site.email}`}>{site.email}</a>
          </address>
          <nav aria-label="Footer" className="grid grid-cols-2 content-start gap-x-6 gap-y-2.5">
            {[...nav, { to: '/privacy', label: 'Privacy policy' }, { to: '/admin', label: 'Owner sign-in' }].map((l) => (
              <Link key={l.to} to={l.to} className="hover:text-white hover:underline">{l.label}</Link>
            ))}
          </nav>
        </div>
        <p className="wrap border-t border-white/10 py-6 text-navy-200/80">
          Published by the pharmacy. This website is not run, approved or verified by any government authority.
        </p>
      </footer>
    </div>
  );
}

export const PageHead = ({ title, children }: { title: string; children?: React.ReactNode }) => (
  <div className="border-b bg-surface">
    <div className="wrap py-12 md:py-16">
      <h1 className="max-w-3xl text-3xl tracking-tight md:text-[2.75rem]">{title}</h1>
      {children && <div className="mt-4 max-w-2xl text-lg text-muted-foreground">{children}</div>}
    </div>
  </div>
);

/** Label and value pairs. Rows without a value are left out. */
export const Facts = ({ rows, className }: { rows: [string, React.ReactNode][]; className?: string }) => (
  <dl className={cn('divide-y border-y', className)}>
    {rows.map(([label, value]) =>
      value ? (
        <div key={label} className="grid gap-x-6 gap-y-0.5 py-3.5 sm:grid-cols-[12rem_1fr]">
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="min-w-0 break-words">{value}</dd>
        </div>
      ) : null,
    )}
  </dl>
);
