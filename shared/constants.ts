// Lists and labels used everywhere. Kept apart from the validation rules so visitors do not download those.
export const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;

export const LICENCE_TYPES = [
  'Form 20: retail sale (other than Schedule C, C(1) and X)',
  'Form 21: retail sale (Schedule C and C(1))',
  'Form 20F: retail sale (Schedule X)',
  'Form 20A: restricted retail sale',
  'Form 21A: restricted retail sale (Schedule C and C(1))',
  'Other',
] as const;

export const DOSAGE_FORMS = [
  'Tablet', 'Capsule', 'Syrup', 'Suspension', 'Injection', 'Inhaler', 'Drops', 'Cream', 'Ointment', 'Gel', 'Powder', 'Sachet', 'Lozenge', 'Other',
] as const;

export const STOCK_STATUSES = ['IN_STOCK', 'LIMITED', 'OUT_OF_STOCK'] as const;
export type StockStatus = (typeof STOCK_STATUSES)[number];
export const STOCK_LABEL: Record<StockStatus, string> = {
  IN_STOCK: 'In Stock',
  LIMITED: 'Limited Stock',
  OUT_OF_STOCK: 'Out of Stock',
};

/** Why a stock entry contradicts itself, or null when it is fine. */
export function stockConflict(status: StockStatus, qty: number | null): string | null {
  if (qty === null) return null;
  if (qty === 0 && status !== 'OUT_OF_STOCK') return `Marked ${STOCK_LABEL[status]} but the quantity is 0`;
  if (qty > 0 && status === 'OUT_OF_STOCK') return `Marked Out of Stock but the quantity is ${qty}`;
  return null;
}

export const DOCUMENT_KINDS = {
  DRUG_LICENCE: { label: 'Drug licence', accept: ['application/pdf'], maxMb: 10 },
  PHARMACIST_REGISTRATION: { label: 'Pharmacist registration', accept: ['application/pdf', 'image/jpeg', 'image/png'], maxMb: 10 },
  LOGO: { label: 'Pharmacy logo', accept: ['image/png', 'image/jpeg', 'image/webp'], maxMb: 5 },
  PHARMACIST_PHOTO: { label: 'Pharmacist photograph', accept: ['image/png', 'image/jpeg', 'image/webp'], maxMb: 5 },
  MEDICINE_PHOTO: { label: 'Medicine photo', accept: ['image/png', 'image/jpeg', 'image/webp'], maxMb: 5 },
} as const;
export type DocumentKind = keyof typeof DOCUMENT_KINDS;
