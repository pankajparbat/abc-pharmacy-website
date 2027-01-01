import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { STOCK_LABEL, type StockStatus } from '@shared/constants.ts';
import type { Counts } from '@shared/types.ts';
import { useApi } from '@/lib/api';

type Item = { id: number; name: string; status: StockStatus };
const shape: Record<StockStatus, string> = { IN_STOCK: 'pill rounded-full', LIMITED: 'pill-half rounded-full', OUT_OF_STOCK: 'torn' };

/**
 * The published stock drawn as a blister pack: a whole pill is in stock, half is limited, a
 * punched-out cavity is out of stock. It is an illustration for sighted visitors with a mouse
 * or touch; the counts below it carry the same facts as text, and /medicines lists every item.
 */
export function Blister({ counts }: { counts: Counts }) {
  const { data: items } = useApi<Item[]>('/public/medicines/glance');
  const [active, setActive] = useState<Item | null>(null);
  const navigate = useNavigate();
  if (!counts.total) return null;
  return (
    <figure>
      <div aria-hidden className="foil grid grid-cols-8 gap-x-[2.2%] gap-y-2.5 rounded-xl p-[4.5%] sm:gap-y-3" onPointerLeave={() => setActive(null)}>
        {/* Empty cavities hold the space until the list arrives, so the page does not jump. */}
        {!items && Array.from({ length: Math.min(48, counts.total) }, (_, i) => <span key={i} className="cavity aspect-square rounded-full" />)}
        {items?.map((item, i) => (
          <button
            key={item.id}
            type="button"
            tabIndex={-1}
            className="cavity grid aspect-square place-items-center rounded-full p-[14%]"
            onPointerEnter={() => setActive(item)}
            onClick={() => navigate(`/medicines?q=${encodeURIComponent(item.name)}`)}
          >
            <span className={`block size-full animate-press ${shape[item.status]}`} style={{ animationDelay: `${120 + (i % 8) * 28 + Math.floor(i / 8) * 55}ms` }} />
          </button>
        ))}
      </div>
      <figcaption className="mt-5 text-sm text-navy-200">
        <p aria-hidden className="h-6 truncate font-medium text-white">{active ? `${active.name}: ${STOCK_LABEL[active.status]}` : counts.total > 48 ? `Each pill is a medicine. Showing 48 of ${counts.total}.` : 'Each pill is a medicine in our published stock'}</p>
        <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1">
          {([['IN_STOCK', counts.inStock], ['LIMITED', counts.limited], ['OUT_OF_STOCK', counts.outOfStock]] as const).map(([status, n]) => (
            <li key={status} className="flex items-center gap-2">
              <span aria-hidden className={`size-3.5 ${shape[status]} ${status === 'OUT_OF_STOCK' ? 'bg-navy-200!' : ''}`} />
              {n} {STOCK_LABEL[status].toLowerCase()}
            </li>
          ))}
        </ul>
      </figcaption>
    </figure>
  );
}
