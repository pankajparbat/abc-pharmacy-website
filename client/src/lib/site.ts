import { useEffect } from 'react';
import { useOutletContext } from 'react-router-dom';
import { DAYS } from '@shared/constants.ts';
import type { Site } from '@shared/types.ts';
import { clock } from './utils';

export const usePublicSite = () => useOutletContext<Site>();

export function useTitle(page: string, site: string) {
  const { notice } = usePublicSite();
  useEffect(() => {
    document.title = `${notice === 'demo' ? '[DEMO] ' : notice ? '[NOT LIVE] ' : ''}${page ? `${page}: ${site}` : site}`;
  }, [page, site, notice]);
}

export const addressLines = ({ address: a }: Site) =>
  [a.line1, a.line2, [a.city, a.district !== a.city && a.district].filter(Boolean).join(', '), `${a.state} ${a.pincode}`].filter(Boolean);
export const tel = (phone: string) => `tel:${phone.replace(/[^\d+]/g, '')}`;
export const whatsappLink = (phone: string) => `https://wa.me/${phone.replace(/\D/g, '')}`;

/** Whether the shop is open now, in Indian time wherever the visitor is. */
export function openState(hours: Site['openingHours'], now = new Date()) {
  const ist = new Date(now.getTime() + 5.5 * 3600_000);
  const day = ist.getUTCDay();
  const time = ist.toISOString().slice(11, 16);
  const today = hours[day];
  if (today && !today.closed && time >= today.open && time < today.close) return { day, open: true, text: `Open until ${clock(today.close)}` };
  if (today && !today.closed && time < today.open) return { day, open: false, text: `Opens at ${clock(today.open)}` };
  for (let i = 1; i <= 7; i++) {
    const next = hours[(day + i) % 7];
    if (next && !next.closed) return { day, open: false, text: `Opens ${i === 1 ? 'tomorrow' : DAYS[next.day]} at ${clock(next.open)}` };
  }
  return { day, open: false, text: 'Closed' };
}
