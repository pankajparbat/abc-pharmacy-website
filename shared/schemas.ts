// Validation shared by the browser forms and the API, so both apply the same rules.
import { z } from 'zod';
import { DAYS, STOCK_STATUSES } from './constants.ts';

export * from './constants.ts';

const text = (max: number, label: string) =>
  z.string().trim().min(1, `Enter ${label}`).max(max, `Keep this under ${max} characters`);
const optionalText = (max: number) => z.string().trim().max(max, `Keep this under ${max} characters`).default('');
const optionalDate = z
  .union([z.literal(''), z.null(), z.iso.date('Enter a valid date')])
  .default(null)
  .transform((v) => v || null);
const optionalUrl = z
  .string()
  .trim()
  .max(500)
  .refine((v) => v === '' || /^https:\/\/\S+$/.test(v), 'Enter a full link starting with https://')
  .default('');
const documentId = z.uuid().nullable().default(null);
const phone = z.string().trim().regex(/^\+?[0-9][0-9 -]{7,16}$/, 'Enter a valid phone number');
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use a 24-hour time such as 09:00');

const today = () => new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10);

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email('Enter a valid email')),
  password: z.string().min(1, 'Enter your password').max(200),
});

export const newPassword = z.string().min(12, 'Use at least 12 characters').max(200);
export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Enter your current password').max(200),
  newPassword,
});


export const openingHoursSchema = z
  .array(z.object({ day: z.number().int().min(0).max(6), closed: z.boolean(), open: time, close: time }))
  .length(7)
  .superRefine((days, ctx) => {
    days.forEach((d, i) => {
      if (d.day !== i) ctx.addIssue({ code: 'custom', path: [i], message: 'Days are out of order' });
      if (!d.closed && d.open >= d.close)
        ctx.addIssue({ code: 'custom', path: [i], message: `${DAYS[i]}: closing time must be after opening time` });
    });
  });
export type OpeningHours = z.infer<typeof openingHoursSchema>;

export const profileSchema = z
  .object({
    name: text(120, 'the pharmacy name'),
    tagline: optionalText(160),
    about: optionalText(4000),
    type: z.enum(['RETAIL', 'HOSPITAL']),
    hospitalName: optionalText(160),
    ownerName: optionalText(120),
    establishedYear: z
      .union([z.literal(''), z.null(), z.coerce.number().int().min(1850, 'Enter a valid year').max(2100, 'Enter a valid year')])
      .default(null)
      .transform((v) => v || null),
    addressLine1: text(200, 'the address'),
    addressLine2: optionalText(200),
    city: text(80, 'the city'),
    district: text(80, 'the district'),
    state: text(80, 'the state'),
    pincode: z.string().trim().regex(/^[1-9]\d{5}$/, 'Enter a 6-digit PIN code'),
    phone,
    whatsapp: z.union([z.literal(''), phone]).default(''),
    email: z.string().trim().pipe(z.email('Enter a valid email')),
    mapUrl: optionalUrl,
    openingHours: openingHoursSchema,
    logoId: documentId,
    isDemo: z.boolean().default(false),
  })
  .refine((v) => v.type === 'RETAIL' || v.hospitalName, { path: ['hospitalName'], message: 'Enter the hospital name' });

const verificationFields = {
  verification: z.enum(['OWNER_SUBMITTED', 'INDEPENDENTLY_CHECKED']).default('OWNER_SUBMITTED'),
  verificationSource: optionalText(200),
  verificationReference: optionalText(300),
  verifiedOn: optionalDate,
};
type Verified = { verification: string; verificationSource: string; verificationReference: string; verifiedOn: string | null };
function checkVerification(v: Verified, ctx: z.RefinementCtx) {
  if (v.verification !== 'INDEPENDENTLY_CHECKED') return;
  const need = (path: string, message: string) => ctx.addIssue({ code: 'custom', path: [path], message });
  if (!v.verificationSource) need('verificationSource', 'Say where this was checked');
  if (!v.verificationReference) need('verificationReference', 'Add a reference or link someone else can follow');
  if (!v.verifiedOn) need('verifiedOn', 'Add the date of the check');
  else if (v.verifiedOn > today()) need('verifiedOn', 'The check date cannot be in the future');
}

export const licenceSchema = z
  .object({
    numbers: z
      .array(z.object({ type: text(120, 'the licence type'), number: text(80, 'the licence number') }))
      .min(1, 'Add at least one licence number')
      .max(6, 'Add at most six licence numbers'),
    licenceHolder: text(160, 'the licence holder'),
    premisesAddress: text(400, 'the licensed premises address'),
    issuingAuthority: optionalText(200),
    issueDate: optionalDate,
    validUntil: optionalDate,
    isPublished: z.boolean().default(true),
    documentId,
    showDocument: z.boolean().default(false),
    isDemo: z.boolean().default(false),
    ...verificationFields,
  })
  .superRefine((v, ctx) => {
    checkVerification(v, ctx);
    if (v.issueDate && v.validUntil && v.validUntil <= v.issueDate)
      ctx.addIssue({ code: 'custom', path: ['validUntil'], message: 'This must be after the issue date' });
    if (v.showDocument && !v.documentId)
      ctx.addIssue({ code: 'custom', path: ['showDocument'], message: 'Upload the document before showing it publicly' });
  });

export const pharmacistSchema = z
  .object({
    fullName: text(120, 'the full name'),
    registrationNumber: text(60, 'the registration number'),
    council: text(160, 'the State Pharmacy Council'),
    qualification: text(120, 'the qualification'),
    dutyHours: optionalText(120),
    registrationValidTo: optionalDate,
    isPublished: z.boolean().default(false),
    consentRecordedOn: optionalDate,
    photoId: documentId,
    registrationDocId: documentId,
    isDemo: z.boolean().default(false),
    ...verificationFields,
  })
  .superRefine((v, ctx) => {
    checkVerification(v, ctx);
    if (v.isPublished && !v.consentRecordedOn)
      ctx.addIssue({ code: 'custom', path: ['consentRecordedOn'], message: 'Record the pharmacist’s consent before publishing' });
    if (v.consentRecordedOn && v.consentRecordedOn > today())
      ctx.addIssue({ code: 'custom', path: ['consentRecordedOn'], message: 'The consent date cannot be in the future' });
  });

export const medicineSchema = z.object({
  name: text(160, 'the medicine name'),
  brandName: text(160, 'the brand name'),
  genericName: text(200, 'the generic name'),
  manufacturer: text(160, 'the manufacturer'),
  composition: text(400, 'the composition'),
  strength: optionalText(80),
  dosageForm: text(60, 'the dosage form'),
  packSize: text(80, 'the pack size'),
  category: text(80, 'a category'),
  prescriptionRequired: z.boolean().default(false),
  photoId: documentId,
});

const quantity = z.number().int('Use a whole number').min(0, 'Quantity cannot be negative').max(1_000_000).nullable();
export const stockUpdateSchema = z.object({
  items: z
    .array(z.object({ medicineId: z.number().int().positive(), status: z.enum(STOCK_STATUSES), quantity }))
    .min(1)
    .max(5000),
});

export const publishSchema = z.object({ draftHash: z.string().length(64), note: optionalText(500) });

const money = z.coerce
  .number({ error: 'Enter a price' })
  .positive('Enter a price above 0')
  .max(99_999_999)
  .refine((v) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-6, 'Use at most two decimal places');
export const pricingSchema = z.object({
  manufacturer: text(160, 'the manufacturer'),
  brandName: text(160, 'the brand name'),
  genericName: text(200, 'the generic name'),
  packSize: optionalText(80),
  ptr: money,
  ptc: money,
  isPublished: z.boolean().default(true),
});

export const settingsSchema = z.object({
  siteUrl: z
    .string()
    .trim()
    .transform((v) => v.replace(/\/+$/, ''))
    .refine(
      (v) => /^https:\/\/[^\s/?#]+$/.test(v) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(v),
      'Enter your address only, such as https://www.yourpharmacy.in',
    ),
  heroHeading: text(120, 'a heading'),
  heroText: text(300, 'an introduction'),
  announcement: optionalText(240),
  metaDescription: optionalText(200),
  showQuantities: z.boolean(),
  pricingEnabled: z.boolean(),
  disclosureIntervalDays: z.coerce.number().int().min(1, 'At least 1 day').max(31, 'At most 31 days'),
  disclosureTime: time,
  reminderLeadHours: z.coerce.number().int().min(0).max(168, 'At most 168 hours (one week)'),
  reminderEmail: z.union([z.literal(''), z.string().trim().pipe(z.email('Enter a valid email'))]),
  privacyContactName: optionalText(120),
  privacyContactEmail: z.union([z.literal(''), z.string().trim().pipe(z.email('Enter a valid email'))]),
  privacyUpdatedOn: optionalDate,
});

/** What the owner records before going live. Each half can be saved on its own, but not half-filled. */
export const launchRecordSchema = z
  .object({
    orderReference: optionalText(120),
    orderSource: optionalText(200),
    orderCheckedOn: optionalDate,
    confirmedBy: optionalText(200),
    confirmationReference: optionalText(300),
    confirmedOn: optionalDate,
  })
  .superRefine((v, ctx) => {
    const groups = [
      [['orderReference', 'Enter the order number and date'], ['orderSource', 'Say who gave you the signed copy'], ['orderCheckedOn', 'Add the day you read it']],
      [['confirmedBy', 'Enter the officer’s name and post'], ['confirmationReference', 'Add the letter number or email date'], ['confirmedOn', 'Add the date of the confirmation']],
    ] as const;
    for (const group of groups) {
      if (!group.some(([k]) => v[k])) continue;
      for (const [k, message] of group) if (!v[k]) ctx.addIssue({ code: 'custom', path: [k], message });
    }
    for (const k of ['orderCheckedOn', 'confirmedOn'] as const) if (v[k] && v[k] > today()) ctx.addIssue({ code: 'custom', path: [k], message: 'This date cannot be in the future' });
  });
