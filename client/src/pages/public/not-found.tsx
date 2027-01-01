import { Link } from 'react-router-dom';
import { PageHead } from '@/components/site-layout';
import { Button } from '@/components/ui/button';
import { usePublicSite, useTitle } from '@/lib/site';

export function NotFound() {
  useTitle('Page not found', usePublicSite().name);
  return (
    <PageHead title="We could not find that page">
      <p>The link may be old or mistyped.</p>
      <Button asChild size="lg" className="mt-6"><Link to="/medicines">Search medicine stock</Link></Button>
    </PageHead>
  );
}
