import { canSeeBids, inviteFor, visibleProjects } from "./access";
import type { Bid, Database, Project, User } from "./types";

export type ProjectSummary = Project & {
  ownerName: string;
  invitedCount: number;
  bidCount: number;
  lowBid: number | null;
  awardedTo: string | null;
  awardedTotal: number | null;
  myInviteStatus: string | null;
  myNdaAccepted: boolean;
};

export function orgName(db: Database, orgId: string) {
  return db.orgs.find((o) => o.id === orgId)?.name ?? "Unknown";
}

export function userName(db: Database, userId: string) {
  return db.users.find((u) => u.id === userId)?.name ?? "Unknown";
}

export function projectBids(db: Database, projectId: string): Bid[] {
  return db.bids.filter((b) => b.projectId === projectId);
}

export function summarize(db: Database, user: User, project: Project): ProjectSummary {
  const bids = projectBids(db, project.id);
  const showBids = canSeeBids(user);
  const awarded = project.awardedBidId ? bids.find((b) => b.id === project.awardedBidId) : undefined;
  const invite = inviteFor(db, user, project.id);
  return {
    ...project,
    ownerName: orgName(db, project.ownerOrgId),
    invitedCount: db.invites.filter((i) => i.projectId === project.id).length,
    bidCount: bids.length,
    lowBid: showBids && bids.length ? Math.min(...bids.map((b) => b.total)) : null,
    awardedTo: awarded ? orgName(db, awarded.contractorOrgId) : null,
    awardedTotal: showBids && awarded ? awarded.total : null,
    myInviteStatus: invite?.status ?? null,
    myNdaAccepted: Boolean(invite?.ndaAcceptedAt),
  };
}

export function projectSummaries(db: Database, user: User) {
  return visibleProjects(db, user).map((p) => summarize(db, user, p));
}

/** Project code for the next new project, e.g. PB-2026-010. */
export function nextProjectCode(db: Database) {
  const year = new Date().getFullYear();
  const max = db.projects.reduce((m, p) => Math.max(m, Number(p.code.split("-")[2]) || 0), 0);
  return `PB-${year}-${String(max + 1).padStart(3, "0")}`;
}
