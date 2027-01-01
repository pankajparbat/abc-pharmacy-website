import { DownloadButton, Page } from '@/components/admin-ui';
import { Card } from '@/components/ui/card';

const reports = [
  { title: 'Pharmacy profile', text: 'Name, address, contact details and opening hours.', files: [['PDF', 'profile.pdf']] },
  { title: 'Licence details', text: 'Licence numbers, holder, address and information status.', files: [['PDF', 'licence.pdf']] },
  { title: 'Pharmacist details', text: 'Registered pharmacists, with photograph and registration.', files: [['PDF', 'pharmacists.pdf']] },
  { title: 'Medicine stock', text: 'The latest published version. Open Weekly Disclosure for earlier ones.', files: [['PDF', 'stock.pdf'], ['Excel', 'stock.xlsx']] },
  { title: 'Weekly disclosure history', text: 'Every published version, with date, totals and number of changes.', files: [['PDF', 'history.pdf'], ['Excel', 'history.xlsx']] },
  { title: 'Medicine pricing', text: 'PTR and PTC for the medicines you have priced.', files: [['PDF', 'pricing.pdf']] },
];

export const Reports = () => (
  <Page title="Reports" description="Each report is created from current records when you download it.">
    <Card>
      <ul className="divide-y">
        {reports.map((r) => (
          <li key={r.title} className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
            <div className="max-w-xl"><h2 className="text-base">{r.title}</h2><p className="text-sm text-muted-foreground">{r.text}</p></div>
            <div className="flex gap-2">{r.files.map(([label, file]) => <DownloadButton key={file} path={`/admin/reports/${file}`}>{label}<span className="sr-only"> of {r.title}</span></DownloadButton>)}</div>
          </li>
        ))}
      </ul>
    </Card>
  </Page>
);
