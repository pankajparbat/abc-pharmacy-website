import type { PublicPharmacist } from '@shared/types.ts';
import { cn } from '@/lib/utils';

export const Portrait = ({ person, className }: { person: Pick<PublicPharmacist, 'fullName' | 'photoUrl'>; className?: string }) => (
  <div className={cn('grid aspect-[4/5] shrink-0 place-items-center overflow-hidden rounded-md bg-navy-100', className)}>
    {person.photoUrl ? (
      <img src={person.photoUrl} alt={`Photograph of ${person.fullName}`} className="size-full object-cover" />
    ) : (
      <span aria-hidden className="text-xl font-semibold text-navy-700">{person.fullName.split(/\s+/).slice(0, 2).map((w) => w[0]).join('')}</span>
    )}
  </div>
);
