import type { PublicPharmacist } from '@shared/types.ts';
import { Portrait } from '@/components/portrait';
import { Facts, PageHead } from '@/components/site-layout';
import { Empty, Failed, Loading } from '@/components/states';
import { DemoTag, VerificationNote } from '@/components/status';
import { useApi } from '@/lib/api';
import { usePublicSite, useTitle } from '@/lib/site';
import { formatDate } from '@/lib/utils';

export function Pharmacists() {
  const site = usePublicSite();
  useTitle('Registered pharmacist', site.name);
  const { data, error, refetch } = useApi<PublicPharmacist[]>('/public/pharmacists');
  return (
    <>
      <PageHead title="Registered pharmacist">The pharmacist responsible for dispensing at {site.name}.</PageHead>
      <div className="wrap space-y-10 py-14 md:py-20">
        {error ? <Failed error={error} retry={refetch} /> : !data ? <Loading /> : !data.length ? <Empty title="No pharmacist details are published yet">Call the pharmacy to ask who is on duty.</Empty> : null}
        {data?.map((p) => (
          <article key={p.id} className="grid gap-x-14 gap-y-8 md:grid-cols-[15rem_1fr]">
            <Portrait person={p} className="w-44 md:w-full" />
            <div>
              <h2 className="text-2xl tracking-tight md:text-3xl">{p.fullName}</h2>
              {p.isDemo && <DemoTag className="mt-3" />}
              <Facts
                className="mt-6"
                rows={[
                  ['Registration number', <span className="font-mono font-medium">{p.registrationNumber}</span>],
                  ['State Pharmacy Council', p.council],
                  ['Qualification', p.qualification],
                  ['Registration valid until', formatDate(p.registrationValidTo)],
                  ['Duty hours', p.dutyHours],
                  ['Last updated here', formatDate(p.updatedAt)],
                ]}
              />
              <div className="mt-5"><VerificationNote value={p.verification} isDemo={p.isDemo} /></div>
            </div>
          </article>
        ))}
      </div>
    </>
  );
}
