export type Role = "admin" | "owner" | "contractor";
export type OrgType = "bloom" | "owner" | "contractor";

export type Org = {
  id: string;
  name: string;
  type: OrgType;
  contactName?: string;
  email?: string;
  phone?: string;
  // Contractor-only fields
  regions?: string[];
  certifiedInstaller?: boolean;
  msaSigned?: boolean;
  msaSignedAt?: string;
  vetted?: boolean;
  notes?: string;
};

export type User = {
  id: string;
  name: string;
  email: string;
  title: string;
  orgId: string;
  role: Role;
};

/** Bloom-Led Install: Bloom levels and awards. Supply & Consult: the customer awards in PowerBid. */
export type Program = "bloom_led" | "supply_consult";

export type ProjectStatus = "submitted" | "bidding" | "leveling" | "awarded";

export type SovItem = {
  id: string;
  code: string;
  description: string;
};

export type Project = {
  id: string;
  code: string;
  name: string;
  ownerOrgId: string;
  program: Program;
  siteAddress: string;
  city: string;
  state: string;
  ahj: string;
  capacityKw: number;
  description: string;
  bidDueDate: string;
  targetCod: string;
  status: ProjectStatus;
  createdAt: string;
  createdBy: string;
  publishedAt?: string;
  ndaRequired: boolean;
  ndaText: string;
  sovItems: SovItem[];
  awardedBidId?: string;
  awardedAt?: string;
  awardedBy?: string;
  awardNote?: string;
};

export type InviteStatus = "invited" | "declined" | "submitted";

export type Invite = {
  id: string;
  projectId: string;
  contractorOrgId: string;
  invitedAt: string;
  invitedBy: string;
  status: InviteStatus;
  ndaAcceptedAt?: string;
  ndaAcceptedBy?: string;
};

export type BidLine = {
  sovItemId: string;
  amount: number;
  note?: string;
};

export type Bid = {
  id: string;
  projectId: string;
  contractorOrgId: string;
  submittedAt: string;
  submittedBy: string;
  revision: number;
  lines: BidLine[];
  total: number;
  scheduleWeeks: number;
  validDays: number;
  exclusions: string;
  clarifications: string;
};

export type DocCategory =
  | "Drawings"
  | "Specifications"
  | "Site / Survey"
  | "Interconnection"
  | "Contract"
  | "Other";

export type ProjectDocument = {
  id: string;
  projectId: string;
  name: string;
  category: DocCategory;
  size: number;
  mime: string;
  storedName: string | null; // null for seeded placeholder docs
  uploadedAt: string;
  uploadedBy: string;
};

export type Activity = {
  id: string;
  projectId: string;
  at: string;
  userId: string;
  message: string;
};

export type Database = {
  version: number;
  orgs: Org[];
  users: User[];
  projects: Project[];
  invites: Invite[];
  bids: Bid[];
  documents: ProjectDocument[];
  activity: Activity[];
};

export const DOC_CATEGORIES: DocCategory[] = [
  "Drawings",
  "Specifications",
  "Site / Survey",
  "Interconnection",
  "Contract",
  "Other",
];

export const PROGRAM_LABEL: Record<Program, string> = {
  bloom_led: "Bloom-Led Install",
  supply_consult: "Supply & Consult",
};

export const STATUS_LABEL: Record<ProjectStatus, string> = {
  submitted: "Bloom review",
  bidding: "Out to bid",
  leveling: "Leveling",
  awarded: "Awarded",
};

export const ROLE_LABEL: Record<Role, string> = {
  admin: "Bloom Admin",
  owner: "Owner / Customer",
  contractor: "GC / EPC",
};
