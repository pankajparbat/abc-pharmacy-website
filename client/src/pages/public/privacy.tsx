import type { ReactNode } from 'react';
import { PageHead } from '@/components/site-layout';
import { usePublicSite, useTitle } from '@/lib/site';
import { formatDate } from '@/lib/utils';

const Part = ({ title, children }: { title: string; children: ReactNode }) => (
  <section><h2 className="text-xl">{title}</h2><div className="mt-3 space-y-3">{children}</div></section>
);

export function Privacy() {
  const site = usePublicSite();
  useTitle('Privacy policy', site.name);
  const { contactName, contactEmail, updatedOn } = site.privacy;
  const mail = <a className="text-leaf-600 underline underline-offset-4" href={`mailto:${contactEmail}`}>{contactEmail}</a>;
  return (
    <>
      <PageHead title="Privacy policy">{updatedOn && `Last updated ${formatDate(updatedOn)}.`}</PageHead>
      <div className="wrap py-14 md:py-20">
        <div className="max-w-2xl space-y-10">
          <Part title="In short">
            <p>You can use this website without an account and without telling us who you are. We do not ask for prescriptions or health information here, show adverts, or use analytics or tracking cookies.</p>
          </Part>
          <Part title="What is processed when you visit">
            <p>Your browser sends its internet address and the page it wants, so the page can be delivered. We use the address briefly to stop abuse, such as too many requests in a minute. Our hosting provider may keep technical logs for security.</p>
            <p>Medicine searches run on our server so it can return results. We do not save your searches or link them to you.</p>
          </Part>
          <Part title="When you contact us">
            <p>If you call, email or message us, we use your details only to answer you. WhatsApp and email are run by other companies under their own privacy policies. Please do not send prescriptions or health details that way.</p>
          </Part>
          <Part title="Personal information we publish">
            <p>We publish the name, photograph, qualification and registration number of our registered pharmacist, with their recorded consent, and the name of our licence holder. Supporting certificates are stored privately.</p>
          </Part>
          <Part title="Owner sign-in">
            <p>Only pharmacy staff can sign in. Signing in sets one strictly necessary cookie, which ends when you sign out or after seven days. We record sign-in attempts and staff actions, with time and internet address, to keep the published information accountable.</p>
          </Part>
          <Part title="Your rights">
            <p>Under India’s Digital Personal Data Protection Act, 2023, you can ask what personal data we hold about you, ask us to correct or erase it, withdraw consent, or raise a complaint. Write to {contactName ? <>{contactName} at </> : null}{mail}. If our answer does not resolve it, you may complain to the Data Protection Board of India.</p>
          </Part>
        </div>
      </div>
    </>
  );
}
