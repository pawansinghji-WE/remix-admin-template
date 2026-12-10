import fs from "node:fs";
import path from "node:path";

import type { LoaderFunctionArgs } from "@remix-run/node";

import { canViewProject, hasNdaAccess } from "~/powerbid/access";
import { requireUser } from "~/powerbid/auth.server";
import { getDb, UPLOAD_DIR } from "~/powerbid/db.server";

/** Document download. Same access rules as the project, plus the NDA gate for bidders. */
export async function loader({ request, params }: LoaderFunctionArgs) {
  const user = await requireUser(request);
  const db = getDb();
  const doc = db.documents.find((d) => d.id === params.docId);
  const project = doc && db.projects.find((p) => p.id === doc.projectId);
  if (!doc || !project || !canViewProject(db, user, project) || !hasNdaAccess(db, user, project) || !doc.storedName) {
    throw new Response("Not found", { status: 404 });
  }
  const file = path.join(UPLOAD_DIR, path.basename(doc.storedName));
  if (!fs.existsSync(file)) throw new Response("File missing", { status: 404 });
  return new Response(fs.readFileSync(file), {
    headers: {
      "Content-Type": doc.mime,
      "Content-Disposition": `attachment; filename="${encodeURIComponent(doc.name)}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
