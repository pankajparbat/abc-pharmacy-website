import nodemailer from 'nodemailer';
import { db, getProfile, getSettings } from '../db.ts';
import { env } from '../env.ts';
import { disclosureTiming, latestDisclosure } from './stock.ts';

export const emailConfigured = !!env.SMTP_URL;
const REPEAT_MS = 24 * 3600_000;

type Mail = { to: string; subject: string; text: string };
const smtp = env.SMTP_URL ? nodemailer.createTransport(env.SMTP_URL) : null;
const deliver = async (mail: Mail) => void (await smtp!.sendMail({ from: env.MAIL_FROM, ...mail }));

/** Emails the owner when the stock disclosure is nearly due or overdue, at most once a day. */
export async function sendReminderIfDue(send: ((mail: Mail) => Promise<void>) | null = smtp && deliver, now = new Date()): Promise<boolean> {
  if (!send) return false;
  const [settings, last] = await Promise.all([
    getSettings(),
    latestDisclosure(),
  ]);
  const timing = disclosureTiming(last?.publishedAt ?? null, settings, now);
  if (!settings.reminderEmail || (timing.state !== 'due_soon' && timing.state !== 'overdue')) return false;

  // Claim the slot first, so two servers cannot both send.
  const claimed = await db.websiteSettings.updateMany({
    where: { id: 1, OR: [{ lastReminderAt: null }, { lastReminderAt: { lt: new Date(now.getTime() - REPEAT_MS) } }] },
    data: { lastReminderAt: now },
  });
  if (!claimed.count) return false;

  const { name } = await getProfile();
  const due = new Date(timing.dueAt!).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'full', timeStyle: 'short' });
  const overdue = timing.state === 'overdue';
  try {
    await send({
      to: settings.reminderEmail,
      subject: overdue ? `Stock disclosure overdue: ${name}` : `Stock disclosure due soon: ${name}`,
      text: `The medicine stock disclosure ${overdue ? 'was' : 'is'} due on ${due} (Indian time).\n\nUpdate and publish it here:\n${settings.siteUrl}/admin/disclosure\n`,
    });
    return true;
  } catch (e) {
    await db.websiteSettings.update({ where: { id: 1 }, data: { lastReminderAt: settings.lastReminderAt } });
    throw e;
  }
}

export function startReminders() {
  if (!emailConfigured) return;
  const run = () => sendReminderIfDue().catch((e) => console.error('Reminder email failed:', e));
  setTimeout(run, 10_000).unref();
  setInterval(run, 3600_000).unref();
}
