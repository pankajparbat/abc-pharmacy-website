import { Facts, PageHead } from '@/components/site-layout';
import { DemoTag } from '@/components/status';
import { addressLines, usePublicSite, useTitle } from '@/lib/site';

export function About() {
  const site = usePublicSite();
  useTitle('About us', site.name);
  return (
    <>
      <PageHead title={`About ${site.name}`}>{site.tagline}</PageHead>
      <div className="wrap grid gap-12 py-14 md:py-20 lg:grid-cols-[1.3fr_1fr]">
        <div className="max-w-2xl space-y-5 text-lg">
          {site.about.split(/\n{2,}/).filter(Boolean).map((p, i) => <p key={i}>{p}</p>)}
        </div>
        <div className="self-start">
        {site.isDemo && <DemoTag className="mb-4" />}
        <Facts
          rows={[
            ['Type', site.type === 'HOSPITAL' ? `Hospital pharmacy at ${site.hospitalName}` : 'Retail pharmacy'],
            ['Owner', site.ownerName],
            ['Established', site.establishedYear],
            ['Address', addressLines(site).join(', ')],
          ]}
        />
        </div>
      </div>
    </>
  );
}
