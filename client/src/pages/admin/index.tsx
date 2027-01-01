import {
  BadgeIndianRupee, CalendarCheck, ClipboardList, ExternalLink, FileBadge, FileBarChart, History, LayoutDashboard, ListChecks, LogOut, Menu, Pill, QrCode, Settings as SettingsIcon, Store, UserRoundCheck,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, Navigate, NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { Toaster } from 'sonner';
import { useQueryClient } from '@tanstack/react-query';
import { Logo } from '@/components/site-layout';
import { Failed } from '@/components/states';
import { Button } from '@/components/ui/button';
import { Dialog, DialogTrigger, SheetContent } from '@/components/ui/dialog';
import { api, useApi, useSite } from '@/lib/api';
import { cn } from '@/lib/utils';
import { Activity } from './activity';
import { Dashboard } from './dashboard';
import { Disclosure } from './disclosure';
import { Launch } from './launch';
import { LicenceAdmin } from './licence';
import { Login } from './login';
import { MedicinesAdmin } from './medicines';
import { PharmacistsAdmin } from './pharmacists';
import { PricingAdmin } from './pricing';
import { Profile } from './profile';
import { Qr } from './qr';
import { Reports } from './reports';
import { Settings } from './settings';
import { Stock } from './stock';

const nav = [
  { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/admin/profile', label: 'Pharmacy Profile', icon: Store },
  { to: '/admin/licence', label: 'Licence Details', icon: FileBadge },
  { to: '/admin/pharmacists', label: 'Pharmacist Details', icon: UserRoundCheck },
  { to: '/admin/medicines', label: 'Medicine Management', icon: Pill },
  { to: '/admin/stock', label: 'Stock Management', icon: ClipboardList },
  { to: '/admin/disclosure', label: 'Weekly Disclosure', icon: CalendarCheck },
  { to: '/admin/pricing', label: 'Hospital Pricing', icon: BadgeIndianRupee },
  { to: '/admin/qr', label: 'QR Code', icon: QrCode },
  { to: '/admin/reports', label: 'Reports', icon: FileBarChart },
  { to: '/admin/settings', label: 'Website Settings', icon: SettingsIcon },
  { to: '/admin/activity', label: 'Activity History', icon: History },
];

const Nav = ({ live }: { live: boolean }) => (
  <nav aria-label="Admin" className="space-y-0.5">
    {[...(live ? [] : [{ to: '/admin/launch', label: 'Go Live', icon: ListChecks, end: false }]), ...nav.map((n) => ({ end: false, ...n }))].map(({ to, label, icon: Icon, end }) => (
      <NavLink key={to} to={to} end={end} className={({ isActive }) => cn('flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium text-navy-200 transition-colors hover:bg-white/6 hover:text-white', isActive && 'bg-white/10 text-white [&_svg]:text-leaf-400')}>
        <Icon aria-hidden className="size-[1.1rem] shrink-0" /> {label}
      </NavLink>
    ))}
  </nav>
);

export default function AdminApp() {
  return <><Admin /><Toaster position="top-center" richColors closeButton toastOptions={{ style: { fontFamily: 'var(--font-sans)' } }} /></>;
}

function Admin() {
  const { data: me, error, refetch } = useApi<{ name: string; email: string }>('/auth/me');
  const { data: site } = useSite();
  const client = useQueryClient();
  const { pathname } = useLocation();
  const [menu, setMenu] = useState(false);
  useEffect(() => {
    window.scrollTo(0, 0);
    setMenu(false);
  }, [pathname]);
  useEffect(() => {
    document.title = `Admin: ${site?.name ?? 'Pharmacy'}`;
  }, [site?.name]);
  // A session that ends mid-visit shows the sign-in form in place, at the same address.
  useEffect(
    () =>
      client.getQueryCache().subscribe((e) => {
        const err = e.type === 'updated' && e.action.type === 'error' ? (e.action.error as { status?: number }) : null;
        if (err?.status === 401 && e.query.queryKey[0] !== '/auth/me') client.resetQueries({ queryKey: ['/auth/me'] });
      }),
    [client],
  );

  if (error?.status === 401) return <Login onDone={() => client.resetQueries()} />;
  if (error) return <div className="wrap max-w-xl py-24"><Failed error={error} retry={refetch} /></div>;
  if (!me) return <div role="status" className="min-h-dvh"><span className="sr-only">Loading</span></div>;

  const signOut = async () => {
    await api('/auth/logout', { method: 'POST' }).catch(() => {});
    client.removeQueries({ predicate: (q) => String(q.queryKey[0]).startsWith('/admin') });
    await client.resetQueries({ queryKey: ['/auth/me'] });
  };
  const side = (
    <>
      <Nav live={!site?.notice} />
      <div className="mt-auto space-y-0.5 border-t border-white/10 pt-4 text-sm">
        <p className="truncate px-3 pb-2 text-navy-200">{me.email}</p>
        <a href="/" target="_blank" className="flex items-center gap-3 rounded-md px-3 py-2 font-medium text-navy-200 hover:bg-white/6 hover:text-white"><ExternalLink aria-hidden className="size-[1.1rem]" /> View website</a>
        <button type="button" onClick={signOut} className="flex w-full items-center gap-3 rounded-md px-3 py-2 font-medium text-navy-200 hover:bg-white/6 hover:text-white"><LogOut aria-hidden className="size-[1.1rem]" /> Sign out</button>
      </div>
    </>
  );

  return (
    <div className="min-h-dvh bg-surface lg:grid lg:grid-cols-[16.5rem_1fr]">
      <aside className="sticky top-0 hidden h-dvh flex-col overflow-y-auto bg-navy-950 p-4 lg:flex">
        <div className="mb-6 px-2 pt-2"><Logo url={site?.logoUrl ?? null} name={site?.name ?? ''} light /></div>
        {side}
      </aside>
      <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 bg-navy-950 px-4 lg:hidden">
        <Logo url={site?.logoUrl ?? null} name={site?.name ?? ''} light />
        <Dialog open={menu} onOpenChange={setMenu}>
          <DialogTrigger asChild><Button variant="ghost" size="icon" className="text-white hover:bg-white/10"><Menu /><span className="sr-only">Open menu</span></Button></DialogTrigger>
          <SheetContent title="Admin menu" className="max-w-xs"><div className="flex flex-1 flex-col overflow-y-auto bg-navy-950 p-3">{side}</div></SheetContent>
        </Dialog>
      </header>
      <main className="mx-auto w-full max-w-6xl min-w-0 px-4 py-8 md:px-8 md:py-10">
        {site?.notice && pathname !== '/admin/launch' && (
          <p className={cn('mb-6 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 rounded-lg px-5 py-3 text-sm', site.notice === 'demo' ? 'bg-destructive text-white' : 'bg-amber-50 text-amber-700')}>
            <span><strong className="font-semibold">{site.notice === 'demo' ? 'DEMO DATA is showing.' : 'Your website is not live yet.'}</strong> Visitors see a warning on every page.</span>
            <Link to="/admin/launch" className="font-medium underline underline-offset-4">Steps to go live</Link>
          </p>
        )}
        <Routes>
          <Route index element={<Dashboard />} />
          <Route path="profile" element={<Profile />} />
          <Route path="licence" element={<LicenceAdmin />} />
          <Route path="pharmacists" element={<PharmacistsAdmin />} />
          <Route path="medicines" element={<MedicinesAdmin />} />
          <Route path="stock" element={<Stock />} />
          <Route path="disclosure" element={<Disclosure />} />
          <Route path="pricing" element={<PricingAdmin />} />
          <Route path="qr" element={<Qr />} />
          <Route path="reports" element={<Reports />} />
          <Route path="settings" element={<Settings />} />
          <Route path="launch" element={<Launch />} />
          <Route path="activity" element={<Activity />} />
          <Route path="*" element={<Navigate to="/admin" replace />} />
        </Routes>
      </main>
    </div>
  );
}
