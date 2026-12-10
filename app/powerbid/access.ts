import type { Database, Invite, Project, User } from "./types";

/**
 * Who can see and do what. Private / invite-only is enforced here:
 * contractors only ever see projects they were invited to, and never see other bids.
 */

export function inviteFor(db: Database, user: User, projectId: string): Invite | undefined {
  if (user.role !== "contractor") return undefined;
  return db.invites.find((i) => i.projectId === projectId && i.contractorOrgId === user.orgId);
}

export function canViewProject(db: Database, user: User, project: Project) {
  if (user.role === "admin") return true;
  if (user.role === "owner") return project.ownerOrgId === user.orgId;
  return Boolean(inviteFor(db, user, project.id));
}

export function visibleProjects(db: Database, user: User) {
  return db.projects
    .filter((p) => canViewProject(db, user, p))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Contractors must accept the project NDA before they can open documents or bid. */
export function hasNdaAccess(db: Database, user: User, project: Project) {
  if (user.role !== "contractor") return true;
  if (!project.ndaRequired) return true;
  return Boolean(inviteFor(db, user, project.id)?.ndaAcceptedAt);
}

export function canSeeBids(user: User) {
  return user.role === "admin" || user.role === "owner";
}

/**
 * Bloom-Led Install: Bloom awards. Supply & Consult: the customer picks the winner
 * (Bloom admins can record an award on the customer's behalf).
 */
export function canAward(user: User, project: Project) {
  if (project.status !== "leveling") return false;
  if (user.role === "admin") return true;
  return user.role === "owner" && project.program === "supply_consult" && project.ownerOrgId === user.orgId;
}

export function canEditDocuments(user: User, project: Project) {
  if (user.role === "admin") return true;
  return user.role === "owner" && project.ownerOrgId === user.orgId && project.status !== "awarded";
}
