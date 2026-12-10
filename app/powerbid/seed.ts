import type {
  Activity,
  Bid,
  Database,
  Invite,
  Org,
  Program,
  Project,
  ProjectDocument,
  ProjectStatus,
  SovItem,
  User,
} from "./types";

/**
 * Demo data for the MVP. Six historical (awarded) projects across several AHJs give the
 * pricing analytics something to work with; three live projects show each stage of the flow.
 */

export const DEFAULT_SOV: (SovItem & { basePerKw: number })[] = [
  { id: "gc", code: "01", description: "General conditions & mobilization", basePerKw: 45 },
  { id: "permit", code: "02", description: "Permitting & AHJ coordination", basePerKw: 15 },
  { id: "civil", code: "03", description: "Civil / site work & grading", basePerKw: 90 },
  { id: "found", code: "04", description: "Foundations & equipment pads", basePerKw: 110 },
  { id: "rig", code: "05", description: "Rigging & equipment setting", basePerKw: 60 },
  { id: "gas", code: "06", description: "Gas piping & meter set", basePerKw: 70 },
  { id: "water", code: "07", description: "Water & drain connections", basePerKw: 25 },
  { id: "elec", code: "08", description: "Electrical BOP & interconnection", basePerKw: 220 },
  { id: "ctrl", code: "09", description: "Controls, comms & SCADA", basePerKw: 35 },
  { id: "fence", code: "10", description: "Fencing, bollards & site restoration", basePerKw: 30 },
  { id: "cx", code: "11", description: "Commissioning support & closeout", basePerKw: 20 },
  { id: "bond", code: "12", description: "Bonds & insurance", basePerKw: 18 },
];

export const defaultSovItems = (): SovItem[] =>
  DEFAULT_SOV.map(({ id, code, description }) => ({ id, code, description }));

export const DEFAULT_NDA =
  "The bidder agrees to keep all project documents, pricing, site information and customer identity confidential, to use them only to prepare a bid for this project, and to delete them on request or if the bidder does not submit a bid.";

const AHJ_FACTOR: Record<string, number> = {
  "City of San Jose, CA": 1.18,
  "City of Fremont, CA": 1.12,
  "City of Hartford, CT": 1.05,
  "Montgomery County, MD": 1.0,
  "City of Newark, NJ": 1.08,
  "City of Fort Worth, TX": 0.88,
};

const CONTRACTOR_FACTOR: Record<string, number> = {
  "org-ironline": 1.0,
  "org-keystone": 1.04,
  "org-ridgeway": 0.96,
  "org-halvorsen": 0.9,
  "org-atlas": 1.02,
};

// Small deterministic PRNG so the seed is the same on every machine.
function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

const orgs: Org[] = [
  { id: "org-bloom", name: "Bloom", type: "bloom" },
  { id: "org-northwind", name: "Northwind Data Centers", type: "owner", contactName: "Priya Shah", email: "priya.shah@northwind.example" },
  { id: "org-summit", name: "Summit Health System", type: "owner", contactName: "Marcus Lee", email: "mlee@summithealth.example" },
  { id: "org-harbor", name: "Harbor Logistics REIT", type: "owner", contactName: "Elena Novak", email: "enovak@harborlogistics.example" },
  {
    id: "org-ironline", name: "Ironline Power Constructors", type: "contractor",
    contactName: "Dana Whitfield", email: "bids@ironline.example", phone: "(408) 555-0142",
    regions: ["CA", "NV", "AZ"], certifiedInstaller: true, msaSigned: true, msaSignedAt: "2025-03-14", vetted: true,
  },
  {
    id: "org-keystone", name: "Keystone EPC Group", type: "contractor",
    contactName: "Sam Okafor", email: "estimating@keystoneepc.example", phone: "(973) 555-0119",
    regions: ["NJ", "NY", "CT", "DE", "MD"], certifiedInstaller: true, msaSigned: true, msaSignedAt: "2025-01-22", vetted: true,
  },
  {
    id: "org-ridgeway", name: "Ridgeway Electrical & Civil", type: "contractor",
    contactName: "Luis Moreno", email: "precon@ridgeway.example", phone: "(214) 555-0177",
    regions: ["CA", "TX"], certifiedInstaller: true, msaSigned: true, msaSignedAt: "2025-06-02", vetted: true,
  },
  {
    id: "org-halvorsen", name: "Halvorsen Builders", type: "contractor",
    contactName: "Kari Halvorsen", email: "bids@halvorsen.example", phone: "(817) 555-0103",
    regions: ["TX", "OK"], certifiedInstaller: false, msaSigned: false, vetted: true,
    notes: "Customer-referred GC. Not a Certified Installer; eligible for Supply & Consult projects only.",
  },
  {
    id: "org-atlas", name: "Atlas Mechanical & Energy", type: "contractor",
    contactName: "Grace Kim", email: "bids@atlasme.example", phone: "(410) 555-0188",
    regions: ["MD", "NJ", "CT", "PA"], certifiedInstaller: true, msaSigned: true, msaSignedAt: "2025-09-30", vetted: true,
  },
  {
    id: "org-coastal", name: "Coastal Grid Services", type: "contractor",
    contactName: "Ben Arturo", email: "info@coastalgrid.example", phone: "(510) 555-0135",
    regions: ["CA"], certifiedInstaller: false, msaSigned: false, vetted: false,
    notes: "Prequalification in progress: safety record and bonding capacity requested.",
  },
];

const users: User[] = [
  { id: "u-admin", name: "Jordan Reyes", email: "jordan.reyes@bloom.example", title: "Preconstruction Manager", orgId: "org-bloom", role: "admin" },
  { id: "u-priya", name: "Priya Shah", email: "priya.shah@northwind.example", title: "Director, Energy Programs", orgId: "org-northwind", role: "owner" },
  { id: "u-marcus", name: "Marcus Lee", email: "mlee@summithealth.example", title: "VP Facilities", orgId: "org-summit", role: "owner" },
  { id: "u-elena", name: "Elena Novak", email: "enovak@harborlogistics.example", title: "Head of Development", orgId: "org-harbor", role: "owner" },
  { id: "u-dana", name: "Dana Whitfield", email: "bids@ironline.example", title: "Chief Estimator", orgId: "org-ironline", role: "contractor" },
  { id: "u-sam", name: "Sam Okafor", email: "estimating@keystoneepc.example", title: "Estimating Manager", orgId: "org-keystone", role: "contractor" },
  { id: "u-luis", name: "Luis Moreno", email: "precon@ridgeway.example", title: "Precon Director", orgId: "org-ridgeway", role: "contractor" },
  { id: "u-kari", name: "Kari Halvorsen", email: "bids@halvorsen.example", title: "Owner", orgId: "org-halvorsen", role: "contractor" },
  { id: "u-grace", name: "Grace Kim", email: "bids@atlasme.example", title: "Senior Estimator", orgId: "org-atlas", role: "contractor" },
];

type ProjectSpec = {
  n: number;
  name: string;
  owner: string;
  program: Program;
  address: string;
  city: string;
  state: string;
  ahj: string;
  kw: number;
  created: string;
  due: string;
  cod: string;
  status: ProjectStatus;
  invited: string[];
  bidders: string[]; // who submitted
  winner?: string;
  awardNote?: string;
  description: string;
};

const specs: ProjectSpec[] = [
  {
    n: 1, name: "Northwind SJC-02 Data Center", owner: "org-northwind", program: "bloom_led",
    address: "2150 Ringwood Ave", city: "San Jose", state: "CA", ahj: "City of San Jose, CA", kw: 1500,
    created: "2025-09-08", due: "2025-10-10", cod: "2026-06-30", status: "awarded",
    invited: ["org-ironline", "org-ridgeway", "org-coastal"], bidders: ["org-ironline", "org-ridgeway"], winner: "org-ridgeway",
    awardNote: "Low bid; clean scope with no material exclusions.",
    description: "Six-server Bloom Energy Server installation serving Hall B critical load, with islanding switchgear tie-in.",
  },
  {
    n: 2, name: "Summit Health – Hartford Campus", owner: "org-summit", program: "supply_consult",
    address: "80 Seymour St", city: "Hartford", state: "CT", ahj: "City of Hartford, CT", kw: 900,
    created: "2025-12-01", due: "2026-01-09", cod: "2026-09-15", status: "awarded",
    invited: ["org-keystone", "org-atlas"], bidders: ["org-keystone", "org-atlas"], winner: "org-atlas",
    awardNote: "Customer selected Atlas for schedule (2 weeks shorter) despite slightly higher price.",
    description: "Combined heat and power-ready fuel cell plant at the central utility building.",
  },
  {
    n: 3, name: "Harbor Logistics – Newark DC", owner: "org-harbor", program: "bloom_led",
    address: "400 Doremus Ave", city: "Newark", state: "NJ", ahj: "City of Newark, NJ", kw: 1200,
    created: "2026-02-02", due: "2026-03-06", cod: "2026-10-31", status: "awarded",
    invited: ["org-keystone", "org-atlas"], bidders: ["org-keystone", "org-atlas"], winner: "org-keystone",
    description: "Fuel cell microgrid for refrigerated distribution center; utility gas service upgrade by others.",
  },
  {
    n: 4, name: "Northwind FRE-01 Campus", owner: "org-northwind", program: "bloom_led",
    address: "45500 Fremont Blvd", city: "Fremont", state: "CA", ahj: "City of Fremont, CA", kw: 2000,
    created: "2026-04-13", due: "2026-05-15", cod: "2027-01-31", status: "awarded",
    invited: ["org-ironline", "org-ridgeway"], bidders: ["org-ironline", "org-ridgeway"], winner: "org-ironline",
    description: "Phase 1 of a 4 MW build-out; pads and conduit for Phase 2 included as alternates.",
  },
  {
    n: 5, name: "Summit Health – Rockville Medical Center", owner: "org-summit", program: "supply_consult",
    address: "9901 Medical Center Dr", city: "Rockville", state: "MD", ahj: "Montgomery County, MD", kw: 600,
    created: "2026-06-01", due: "2026-07-02", cod: "2027-02-28", status: "awarded",
    invited: ["org-atlas", "org-keystone"], bidders: ["org-atlas", "org-keystone"], winner: "org-atlas",
    description: "Rooftop-adjacent pad installation with structural reinforcement by owner's engineer.",
  },
  {
    n: 6, name: "Harbor Logistics – Fort Worth Cross-Dock", owner: "org-harbor", program: "supply_consult",
    address: "13600 Independence Pkwy", city: "Fort Worth", state: "TX", ahj: "City of Fort Worth, TX", kw: 1000,
    created: "2026-07-20", due: "2026-08-21", cod: "2027-03-31", status: "awarded",
    invited: ["org-ridgeway", "org-halvorsen"], bidders: ["org-ridgeway", "org-halvorsen"], winner: "org-halvorsen",
    awardNote: "Customer's preferred local GC; awarded outside Bloom MSA.",
    description: "Greenfield pad site; customer-held GC relationship.",
  },
  {
    n: 7, name: "Northwind SJC-03 Data Center", owner: "org-northwind", program: "bloom_led",
    address: "2200 Ringwood Ave", city: "San Jose", state: "CA", ahj: "City of San Jose, CA", kw: 2500,
    created: "2026-10-19", due: "2026-12-05", cod: "2027-09-30", status: "leveling",
    invited: ["org-ironline", "org-ridgeway", "org-keystone"], bidders: ["org-ironline", "org-ridgeway", "org-keystone"],
    description: "Ten-server installation adjacent to SJC-02. Shared gas header with existing plant; new 21 kV switchgear lineup.",
  },
  {
    n: 8, name: "Summit Health – Bethesda Tower", owner: "org-summit", program: "supply_consult",
    address: "6900 Wisconsin Ave", city: "Bethesda", state: "MD", ahj: "Montgomery County, MD", kw: 750,
    created: "2026-11-16", due: "2026-12-22", cod: "2027-08-31", status: "bidding",
    invited: ["org-atlas", "org-keystone", "org-halvorsen"], bidders: ["org-atlas"],
    description: "Parking-structure level pad with crane pick from Wisconsin Ave; night work required for lane closures.",
  },
  {
    n: 9, name: "Harbor Logistics – Fremont Last-Mile Hub", owner: "org-harbor", program: "bloom_led",
    address: "48000 Kato Rd", city: "Fremont", state: "CA", ahj: "City of Fremont, CA", kw: 800,
    created: "2026-12-08", due: "2027-01-22", cod: "2027-10-31", status: "submitted",
    invited: [], bidders: [],
    description: "New last-mile hub; fuel cells to offset EV fleet charging load. Utility capacity study attached.",
  },
];

function addDays(iso: string, days: number) {
  const d = new Date(`${iso}T15:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString();
}

export function buildSeed(): Database {
  const projects: Project[] = [];
  const invites: Invite[] = [];
  const bids: Bid[] = [];
  const documents: ProjectDocument[] = [];
  const activity: Activity[] = [];
  const ownerUser = (orgId: string) => users.find((u) => u.orgId === orgId)!;
  const contractorUser = (orgId: string) => users.find((u) => u.orgId === orgId)?.id ?? "u-admin";

  let actN = 0;
  const log = (projectId: string, at: string, userId: string, message: string) =>
    activity.push({ id: `act-${++actN}`, projectId, at, userId, message });

  for (const s of specs) {
    const id = `prj-${s.n}`;
    const year = s.created.slice(0, 4);
    const createdAt = addDays(s.created, 0);
    const publishedAt = s.status === "submitted" ? undefined : addDays(s.created, 3);
    const owner = ownerUser(s.owner);

    const project: Project = {
      id,
      code: `PB-${year}-${String(s.n).padStart(3, "0")}`,
      name: s.name,
      ownerOrgId: s.owner,
      program: s.program,
      siteAddress: s.address,
      city: s.city,
      state: s.state,
      ahj: s.ahj,
      capacityKw: s.kw,
      description: s.description,
      bidDueDate: s.due,
      targetCod: s.cod,
      status: s.status,
      createdAt,
      createdBy: owner.id,
      publishedAt,
      ndaRequired: true,
      ndaText: DEFAULT_NDA,
      sovItems: defaultSovItems(),
    };

    log(id, createdAt, owner.id, "Project submitted to Bloom");
    for (const [i, [name, category, size]] of (
      [
        ["Site plan & equipment layout.pdf", "Drawings", 4_812_331],
        ["Single-line diagram.pdf", "Drawings", 1_204_877],
        ["Geotechnical report.pdf", "Site / Survey", 8_311_002],
        ["Utility interconnection application.pdf", "Interconnection", 640_221],
      ] as const
    ).entries()) {
      documents.push({
        id: `doc-${s.n}-${i + 1}`,
        projectId: id,
        name,
        category,
        size,
        mime: "application/pdf",
        storedName: null,
        uploadedAt: createdAt,
        uploadedBy: owner.id,
      });
    }

    if (publishedAt) {
      log(id, publishedAt, "u-admin", `RFP published to ${s.invited.length} invited bidders`);
    }

    const rand = rng(s.n * 7919);
    for (const orgId of s.invited) {
      const submitted = s.bidders.includes(orgId);
      const ndaAt = addDays(s.created, 4 + Math.floor(rand() * 3));
      invites.push({
        id: `inv-${s.n}-${orgId}`,
        projectId: id,
        contractorOrgId: orgId,
        invitedAt: publishedAt!,
        invitedBy: "u-admin",
        status: submitted ? "submitted" : orgId === "org-coastal" ? "declined" : "invited",
        ndaAcceptedAt: submitted ? ndaAt : undefined,
        ndaAcceptedBy: submitted ? contractorUser(orgId) : undefined,
      });
      if (!submitted) continue;

      const factor = AHJ_FACTOR[s.ahj] * (CONTRACTOR_FACTOR[orgId] ?? 1);
      const lines = DEFAULT_SOV.map((item) => ({
        sovItemId: item.id,
        amount: Math.round((item.basePerKw * s.kw * factor * (0.86 + rand() * 0.28)) / 100) * 100,
      }));
      const total = lines.reduce((sum, l) => sum + l.amount, 0);
      const submittedAt =
        s.status === "bidding"
          ? addDays(s.created, 9 + Math.floor(rand() * 4)) // live project: bids already in, due date still ahead
          : addDays(s.due, -1 - Math.floor(rand() * 4));
      const bid: Bid = {
        id: `bid-${s.n}-${orgId}`,
        projectId: id,
        contractorOrgId: orgId,
        submittedAt,
        submittedBy: contractorUser(orgId),
        revision: 1,
        lines,
        total,
        scheduleWeeks: 14 + Math.floor(rand() * 10),
        validDays: 60,
        exclusions:
          orgId === "org-keystone"
            ? "Utility gas service upgrade; rock excavation; night/weekend premium time."
            : orgId === "org-halvorsen"
              ? "Bonds; SCADA integration; permit fees."
              : "Utility fees; hazardous material abatement.",
        clarifications: "Pricing based on drawings listed in the RFP. Owner provides laydown area within 300 ft of pads.",
      };
      bids.push(bid);
      log(id, submittedAt, bid.submittedBy, `Bid submitted (${Math.round(total).toLocaleString("en-US")} USD)`);
    }

    if (s.status === "leveling") {
      log(id, addDays(s.due, 1), "u-admin", "Bidding closed; moved to leveling");
    }

    if (s.winner) {
      const winning = bids.find((b) => b.projectId === id && b.contractorOrgId === s.winner)!;
      const awardedBy = s.program === "supply_consult" ? owner.id : "u-admin";
      project.awardedBidId = winning.id;
      project.awardedAt = addDays(s.due, 12);
      project.awardedBy = awardedBy;
      project.awardNote = s.awardNote ?? "Low bid; scope aligned with SOV.";
      const winnerName = orgs.find((o) => o.id === s.winner)!.name;
      log(id, project.awardedAt, awardedBy, `Awarded to ${winnerName}`);
    }

    projects.push(project);
  }

  return { version: 1, orgs, users, projects, invites, bids, documents, activity };
}
