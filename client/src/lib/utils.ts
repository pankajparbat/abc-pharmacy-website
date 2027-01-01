import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs));

const IST = 'Asia/Kolkata';
export const formatDate = (v: string | null | undefined) =>
  v ? new Date(v).toLocaleDateString('en-IN', { timeZone: IST, day: 'numeric', month: 'long', year: 'numeric' }) : '';
export const formatShortDate = (v: string | null | undefined) =>
  v ? new Date(v).toLocaleDateString('en-IN', { timeZone: IST, day: 'numeric', month: 'short', year: 'numeric' }) : '';
export const formatDateTime = (v: string | null | undefined) =>
  v ? new Date(v).toLocaleString('en-IN', { timeZone: IST, day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '';

export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-IN')} ${n === 1 ? one : many}`;

export const clock = (t: string) => {
  const [h, m] = t.split(':').map(Number) as [number, number];
  return `${h % 12 || 12}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h < 12 ? 'am' : 'pm'}`;
};

export const relativeDay = (iso: string, now = new Date()) => {
  const index = (d: Date) => Math.floor((d.getTime() + 5.5 * 3600_000) / 86_400_000);
  const days = index(new Date(iso)) - index(now);
  if (days === 0) return 'today';
  return new Intl.RelativeTimeFormat('en-IN', { numeric: 'auto' }).format(days, 'day');
};
