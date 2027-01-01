import type { StockStatus } from './constants.ts';
import type { OpeningHours } from './schemas.ts';

export type SnapshotItem = {
  id: number;
  name: string;
  brandName: string;
  genericName: string;
  manufacturer: string;
  composition: string;
  strength: string;
  dosageForm: string;
  packSize: string;
  category: string;
  prescriptionRequired: boolean;
  status: StockStatus;
  quantity: number | null;
  photoId: string | null;
  updatedAt: string;
  isDemo?: boolean;
};
export type PublicMedicine = Omit<SnapshotItem, 'quantity' | 'photoId'> & { quantity?: number | null; photoUrl: string | null };

export type StockChange = {
  type: 'added' | 'removed' | 'changed';
  id: number;
  label: string;
  status?: StockStatus;
  fields: { field: string; from: string; to: string }[];
};

export type DisclosureState = 'never' | 'ok' | 'due_soon' | 'overdue';
export type DisclosureTiming = { state: DisclosureState; lastPublishedAt: string | null; dueAt: string | null };

export type Counts = { total: number; inStock: number; limited: number; outOfStock: number };

export type Site = {
  name: string;
  tagline: string;
  about: string;
  type: 'RETAIL' | 'HOSPITAL';
  hospitalName: string | null;
  ownerName: string;
  establishedYear: number | null;
  address: { line1: string; line2: string; city: string; district: string; state: string; pincode: string };
  phone: string;
  whatsapp: string;
  email: string;
  mapUrl: string;
  openingHours: OpeningHours;
  logoUrl: string | null;
  /** 'demo' while any made-up record is showing, 'preview' until the owner goes live, then null. */
  notice: 'demo' | 'preview' | null;
  /** True while the name, address and contact details are made up. */
  isDemo: boolean;
  heroHeading: string;
  heroText: string;
  announcement: string;
  pricingEnabled: boolean;
  showQuantities: boolean;
  privacy: { contactName: string; contactEmail: string; updatedOn: string | null };
  disclosure: { version: number | null; publishedAt: string | null; dueAt: string | null; intervalDays: number; counts: Counts };
  updatedAt: string;
};

export type Verification = {
  status: 'OWNER_SUBMITTED' | 'INDEPENDENTLY_CHECKED';
  source: string | null;
  reference: string | null;
  checkedOn: string | null;
};
export type PublicLicence = {
  isDemo: boolean;
  numbers: { type: string; number: string }[];
  licenceHolder: string;
  premisesAddress: string;
  issuingAuthority: string;
  issueDate: string | null;
  validUntil: string | null;
  documentUrl: string | null;
  verification: Verification;
  updatedAt: string;
};
export type PublicPharmacist = {
  id: number;
  isDemo: boolean;
  fullName: string;
  registrationNumber: string;
  council: string;
  qualification: string;
  dutyHours: string;
  registrationValidTo: string | null;
  photoUrl: string | null;
  verification: Verification;
  updatedAt: string;
};

export type LaunchCheck = { id: string; done: boolean; required: boolean; label: string; help: string; to: string };
export type Launch = {
  live: boolean;
  siteUrl: string;
  launchedAt: string | null;
  checks: LaunchCheck[];
  /** How many made-up records are left. */
  demo: { profile: boolean; licence: boolean; pharmacists: number; medicines: number; prices: number };
  record: { orderReference: string; orderSource: string; orderCheckedOn: string | null; confirmedBy: string; confirmationReference: string; confirmedOn: string | null };
};
