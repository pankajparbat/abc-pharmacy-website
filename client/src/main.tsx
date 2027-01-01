import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { ApiError } from '@/lib/api';
import { SiteLayout } from '@/components/site-layout';
import { About } from '@/pages/public/about';
import { Contact } from '@/pages/public/contact';
import { Home } from '@/pages/public/home';
import { Licence } from '@/pages/public/licence';
import { Medicines } from '@/pages/public/medicines';
import { NotFound } from '@/pages/public/not-found';
import { Pharmacists } from '@/pages/public/pharmacists';
import { Pricing } from '@/pages/public/pricing';
import { Privacy } from '@/pages/public/privacy';
import './index.css';

// Visitors never download the dashboard code.
const Admin = lazy(() => import('@/pages/admin'));

const client = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, retry: (count, error) => count < 2 && (!(error instanceof ApiError) || error.status === 0 || error.status >= 500) },
  },
});

// The server writes this into the page, so the first screen needs no extra request.
const first = document.getElementById('site-data')?.textContent;
if (first) client.setQueryData(['/public/site', '/public/site'], JSON.parse(first));

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={client}>
      <BrowserRouter>
        <Routes>
          <Route element={<SiteLayout />}>
            <Route index element={<Home />} />
            <Route path="about" element={<About />} />
            <Route path="licence" element={<Licence />} />
            <Route path="pharmacist" element={<Pharmacists />} />
            <Route path="medicines" element={<Medicines />} />
            <Route path="pricing" element={<Pricing />} />
            <Route path="contact" element={<Contact />} />
            <Route path="privacy" element={<Privacy />} />
            <Route path="*" element={<NotFound />} />
          </Route>
          <Route path="admin/*" element={<Suspense fallback={null}><Admin /></Suspense>} />
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
);
