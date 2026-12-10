import { canViewProject } from "./access";
import { requireUser } from "./auth.server";
import { getDb } from "./db.server";

/** Load a project the current user may see, or throw 404 (never reveal private projects). */
export async function requireProject(request: Request, projectId: string | undefined) {
  const user = await requireUser(request);
  const db = getDb();
  const project = db.projects.find((p) => p.id === projectId);
  if (!project || !canViewProject(db, user, project)) {
    throw new Response("Project not found.", { status: 404 });
  }
  return { user, db, project };
}
