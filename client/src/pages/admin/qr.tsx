import { Printer } from 'lucide-react';
import { Link } from 'react-router-dom';
import { DownloadButton, Notice, Page } from '@/components/admin-ui';
import { Failed, Loading } from '@/components/states';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useApi } from '@/lib/api';

export function Qr() {
  const { data, error, refetch, dataUpdatedAt } = useApi<{ url: string; localOnly: boolean }>('/admin/qr');
  return (
    <Page title="QR Code" description="Visitors who scan this open your medicine stock page.">
      {error ? <Failed error={error} retry={refetch} /> : !data ? <Loading /> : (
        <div className="space-y-5">
          {data.localOnly && <Notice action={<Button asChild size="sm"><Link to="/admin/settings">Set website address</Link></Button>}><strong className="font-semibold">Do not print this yet.</strong> It points to this computer, so phones cannot open it. Set your real website address first.</Notice>}
          <Card className="grid gap-8 p-6 md:grid-cols-[20rem_1fr] md:p-8">
            <img src={`/api/admin/qr/code.png?inline=1&t=${dataUpdatedAt}`} alt={`QR code that opens ${data.url}`} width={1200} height={1560} className="w-full rounded-md border" />
            <div>
              <p className="text-sm text-muted-foreground">Opens</p>
              <a href={data.url} target="_blank" className="font-mono break-all text-leaf-600 underline underline-offset-4">{data.url}</a>
              <ul className="mt-8 divide-y border-y">
                {[
                  { title: 'Image', text: 'PNG with your name and logo, for WhatsApp or a designer.', action: <DownloadButton path="/admin/qr/code.png">Download PNG</DownloadButton> },
                  { title: 'Counter card', text: 'A6 PDF, to stand at the billing counter.', action: <DownloadButton path="/admin/qr/card.pdf">Download PDF</DownloadButton> },
                  { title: 'Poster', text: 'A4 PDF in English and Hindi, with your address and phone number.', action: <><Button asChild variant="outline"><a href="/api/admin/qr/poster.pdf?inline=1" target="_blank"><Printer /> Open to print</a></Button><DownloadButton path="/admin/qr/poster.pdf">Download PDF</DownloadButton></> },
                ].map((r) => (
                  <li key={r.title} className="flex flex-wrap items-center justify-between gap-4 py-4"><div><p className="font-medium text-navy-900">{r.title}</p><p className="text-sm text-muted-foreground">{r.text}</p></div><div className="flex flex-wrap gap-2">{r.action}</div></li>
                ))}
              </ul>
              <p className="mt-6 text-sm text-muted-foreground">Scan a printed copy with your own phone before you display it. If you change your website address later, print it again.</p>
            </div>
          </Card>
        </div>
      )}
    </Page>
  );
}
