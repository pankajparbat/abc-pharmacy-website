import { Check, Minus, TriangleAlert } from 'lucide-react';
import { STOCK_LABEL, type StockStatus } from '@shared/constants.ts';
import type { Verification } from '@shared/types.ts';
import { cn, formatDate } from '@/lib/utils';

const look = {
  IN_STOCK: { icon: Check, className: 'bg-leaf-50 text-leaf-700' },
  LIMITED: { icon: TriangleAlert, className: 'bg-amber-50 text-amber-700' },
  OUT_OF_STOCK: { icon: Minus, className: 'bg-secondary text-muted-foreground' },
} as const;

export function StockTag({ status, className }: { status: StockStatus; className?: string }) {
  const { icon: Icon, className: tone } = look[status];
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-sm px-2 py-1 text-xs font-medium whitespace-nowrap', tone, className)}>
      <Icon aria-hidden className="size-3.5" strokeWidth={2.5} />
      {STOCK_LABEL[status]}
    </span>
  );
}

/** On every made-up record, wherever it appears. */
export const DemoTag = ({ className }: { className?: string }) => (
  <span className={cn('inline-flex items-center rounded-sm bg-destructive px-1.5 py-0.5 align-middle font-sans text-[0.6875rem] leading-4 font-semibold tracking-wide whitespace-nowrap text-white', className)}>DEMO DATA</span>
);

/** States who stands behind the information. It never implies government approval. */
export function VerificationNote({ value, isDemo }: { value: Verification; isDemo: boolean }) {
  if (isDemo) return <p className="text-sm text-destructive"><strong className="font-semibold">Demo data.</strong> These details are made up to show how the page looks. Do not rely on them.</p>;
  if (value.status === 'OWNER_SUBMITTED')
    return (
      <p className="text-sm text-muted-foreground">
        <strong className="font-medium text-foreground">Submitted by the pharmacy.</strong> These details have not been independently checked.
      </p>
    );
  const link = value.reference && /^https:\/\/\S+$/.test(value.reference) ? value.reference : null;
  return (
    <div className="text-sm text-muted-foreground">
      <p>
        <strong className="font-medium text-foreground">Checked against {value.source}</strong> on {formatDate(value.checkedOn)}, as recorded by the pharmacy. This is not an approval by any government authority.
      </p>
      <p className="mt-1 break-words">
        Reference:{' '}
        {link ? (
          <a className="text-leaf-600 underline underline-offset-4" href={link} target="_blank" rel="noreferrer nofollow">
            {link}
          </a>
        ) : (
          value.reference
        )}
      </p>
    </div>
  );
}
