import { FileText } from 'lucide-react';
import type { PublicLicence } from '@shared/types.ts';
import { Facts, PageHead } from '@/components/site-layout';
import { Empty, Failed, Loading } from '@/components/states';
import { DemoTag, VerificationNote } from '@/components/status';
import { Button } from '@/components/ui/button';
import { useApi } from '@/lib/api';
import { usePublicSite, useTitle } from '@/lib/site';
import { formatDate } from '@/lib/utils';

export function Licence() {
  const site = usePublicSite();
  useTitle('Drug licence information', site.name);
  const { data, error, refetch } = useApi<PublicLicence | null>('/public/licence');
  const l = data;
  return (
    <>
      <PageHead title="Drug licence information">The licence under which {site.name} sells medicines.</PageHead>
      <div className="wrap space-y-10 py-14 md:py-20">
        {error ? <Failed error={error} retry={refetch} /> : data === undefined ? <Loading /> : !data ? <Empty title="No licence details are published yet">Call the pharmacy to ask about its licence.</Empty> : null}
        {l && (
          <article className="grid gap-x-14 gap-y-6 rounded-lg border p-6 md:p-10 lg:grid-cols-[1fr_1.7fr]">
            <div>
              {l.isDemo && <DemoTag className="mb-4" />}
              <h2 className="text-base">{l.numbers.length > 1 ? 'Licence numbers' : 'Licence number'}</h2>
              <ul className="mt-3 space-y-5">
                {l.numbers.map((n) => <li key={n.type + n.number}><span className="block font-mono text-2xl font-medium break-words text-navy-900">{n.number}</span><span className="mt-1 block text-sm text-muted-foreground">{n.type}</span></li>)}
              </ul>
              {l.documentUrl && (
                <Button asChild variant="outline" className="mt-6"><a href={l.documentUrl} target="_blank" rel="noreferrer"><FileText /> View licence copy (PDF)</a></Button>
              )}
            </div>
            <div>
              <Facts
                rows={[
                  ['Pharmacy', site.name],
                  ['Licence holder', l.licenceHolder],
                  ['Licensed premises', l.premisesAddress],
                  ['Issuing authority', l.issuingAuthority],
                  ['Issue date', formatDate(l.issueDate)],
                  ['Valid or retained until', formatDate(l.validUntil)],
                  ['Last updated here', formatDate(l.updatedAt)],
                ]}
              />
              <div className="mt-5"><VerificationNote value={l.verification} isDemo={l.isDemo} /></div>
            </div>
          </article>
        )}
      </div>
    </>
  );
}
