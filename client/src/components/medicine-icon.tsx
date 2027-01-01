// A square illustration stands in for a real product photo: the demo data has no photos,
// and a real pharmacy's own medicine photos belong in its own uploads, not invented here.
import type { ReactElement } from 'react';
import { cn } from '@/lib/utils';

const STRIP = (
  <>
    <rect x="18" y="30" width="64" height="40" rx="7" className="fill-white stroke-current" strokeWidth="3" />
    <line x1="18" y1="44" x2="82" y2="44" className="stroke-current" strokeWidth="2" />
    <line x1="18" y1="58" x2="82" y2="58" className="stroke-current" strokeWidth="2" />
    {[26, 42, 58, 74].map((cx) => (
      <circle key={`${cx}-a`} cx={cx} cy={37} r={3.4} className="fill-current" />
    ))}
    {[26, 42, 58, 74].map((cx) => (
      <circle key={`${cx}-b`} cx={cx} cy={51} r={3.4} className="fill-current" />
    ))}
    {[26, 42, 58, 74].map((cx) => (
      <circle key={`${cx}-c`} cx={cx} cy={65} r={3.4} className="fill-current" />
    ))}
  </>
);

const BOTTLE = (
  <>
    <rect x="37" y="14" width="26" height="12" rx="2.5" className="fill-current" />
    <path d="M34 26h32v46a8 8 0 0 1-8 8H42a8 8 0 0 1-8-8V26z" className="fill-white stroke-current" strokeWidth="3" />
    <rect x="38" y="46" width="24" height="18" rx="2" className="fill-current opacity-15" />
  </>
);

const CAPSULE = (
  <>
    <rect x="22" y="44" width="56" height="22" rx="11" className="fill-white stroke-current" strokeWidth="3" />
    <path d="M50 44h28a11 11 0 0 1 0 22H50z" className="fill-current opacity-80" />
  </>
);

const SYRINGE = (
  <>
    <rect x="44" y="12" width="12" height="16" rx="2" className="fill-current" />
    <path d="M40 28h20v44l-10 14-10-14z" className="fill-white stroke-current" strokeWidth="3" />
    <rect x="41" y="50" width="18" height="12" className="fill-current opacity-15" />
    <line x1="34" y1="28" x2="66" y2="28" className="stroke-current" strokeWidth="2" />
  </>
);

const INHALER = (
  <>
    <rect x="34" y="14" width="32" height="44" rx="9" className="fill-white stroke-current" strokeWidth="3" />
    <path d="M28 58h44l-6 28H34z" className="fill-current" />
    <rect x="44" y="6" width="12" height="10" rx="2" className="fill-current" />
  </>
);

const DROPS = (
  <path d="M50 12c14 18 20 30 20 40a20 20 0 1 1-40 0c0-10 6-22 20-40z" className="fill-white stroke-current" strokeWidth="3" />
);

const CREAM = (
  <>
    <path d="M32 30h36l4 46a8 8 0 0 1-8 8H36a8 8 0 0 1-8-8z" className="fill-white stroke-current" strokeWidth="3" />
    <rect x="30" y="18" width="40" height="14" rx="3" className="fill-current" />
  </>
);

const POWDER = (
  <>
    <path d="M30 26h40l8 52a6 6 0 0 1-6 7H28a6 6 0 0 1-6-7z" className="fill-white stroke-current" strokeWidth="3" />
    <line x1="24" y1="44" x2="76" y2="44" className="stroke-current" strokeWidth="2" />
  </>
);

const LOZENGE = (
  <>
    <rect x="20" y="40" width="60" height="26" rx="13" className="fill-white stroke-current" strokeWidth="3" />
    <circle cx="50" cy="53" r="6" className="fill-current opacity-60" />
  </>
);

const OTHER = <rect x="26" y="26" width="48" height="48" rx="10" className="fill-white stroke-current" strokeWidth="3" />;

const SHAPES: Record<string, ReactElement> = {
  Tablet: STRIP,
  Capsule: CAPSULE,
  Syrup: BOTTLE,
  Suspension: BOTTLE,
  Injection: SYRINGE,
  Inhaler: INHALER,
  Drops: DROPS,
  Cream: CREAM,
  Ointment: CREAM,
  Gel: CREAM,
  Powder: POWDER,
  Sachet: POWDER,
  Lozenge: LOZENGE,
  Other: OTHER,
};

const TONES = ['text-leaf-600', 'text-navy-700', 'text-amber-600', 'text-sky-600', 'text-rose-500', 'text-violet-600'];
function toneFor(seed: string) {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return TONES[h % TONES.length];
}

/** A square tile, sized by its container, standing in for a product photo. */
export function MedicineIcon({ dosageForm, seed, className }: { dosageForm: string; seed: string; className?: string }) {
  const shape = SHAPES[dosageForm] ?? OTHER;
  return (
    <svg viewBox="0 0 100 100" aria-hidden className={cn('size-full', toneFor(seed), className)}>
      <rect width="100" height="100" className="fill-current opacity-[0.08]" />
      {shape}
    </svg>
  );
}
