import type { ActionFunctionArgs, LoaderFunctionArgs } from "@remix-run/node";
import { Form, Link, useLoaderData, useNavigation } from "@remix-run/react";

import { canEditDocuments, hasNdaAccess } from "~/powerbid/access";
import { Badge, btn, Card, Empty, inputClass, Notice } from "~/powerbid/components/ui";
import { logActivity, mutate } from "~/powerbid/db.server";
import { dateTime, fileSize } from "~/powerbid/format";
import { requireProject } from "~/powerbid/project.server";
import { userName } from "~/powerbid/queries.server";
import type { DocCategory } from "~/powerbid/types";
import { DOC_CATEGORIES } from "~/powerbid/types";
import { parseUploadForm, storeFiles } from "~/powerbid/uploads.server";

export async function loader({ request, params }: LoaderFunctionArgs) {
  const { user, db, project } = await requireProject(request, params.id);
  const ndaOk = hasNdaAccess(db, user, project);
  const docs = ndaOk
    ? db.documents
        .filter((d) => d.projectId === project.id)
        .map((d) => ({ ...d, uploadedByName: userName(db, d.uploadedBy) }))
        .sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name))
    : [];
  return { projectId: project.id, ndaOk, docs, canEdit: canEditDocuments(user, project) };
}

export async function action({ request, params }: ActionFunctionArgs) {
  const { user, project } = await requireProject(request, params.id);
  if (!canEditDocuments(user, project)) throw new Response("Not allowed", { status: 403 });
  const form = await parseUploadForm(request);
  const category = (String(form.get("category")) || "Other") as DocCategory;
  const docs = await storeFiles(form.getAll("files"), project.id, category, user.id);
  if (docs.length) {
    mutate((db) => {
      db.documents.push(...docs);
      logActivity(db, project.id, user.id, `Uploaded ${docs.map((d) => d.name).join(", ")}`);
    });
  }
  return { uploaded: docs.length };
}

export default function Documents() {
  const { projectId, ndaOk, docs, canEdit } = useLoaderData<typeof loader>();
  const busy = useNavigation().state === "submitting";

  if (!ndaOk) {
    return (
      <Notice tone="warn">
        Project documents unlock after you accept the NDA.{" "}
        <Link to={`/portal/projects/${projectId}/bid`} className="font-medium underline">
          Review and accept the NDA
        </Link>
      </Notice>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <Card title={`Documents (${docs.length})`} className="lg:col-span-2" bodyClass="">
        {docs.length === 0 ? (
          <div className="p-5">
            <Empty>No documents yet.</Empty>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {docs.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center gap-3 px-5 py-3 text-sm">
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium text-slate-900">{d.name}</div>
                  <div className="text-xs text-slate-500">
                    {fileSize(d.size)} · {d.uploadedByName} · {dateTime(d.uploadedAt)}
                  </div>
                </div>
                <Badge>{d.category}</Badge>
                {d.storedName ? (
                  <a href={`/portal/documents/${d.id}`} className={btn("secondary", "py-1 text-xs")}>
                    Download
                  </a>
                ) : (
                  <span className="text-xs text-slate-400" title="Seeded demo record without a file">
                    Demo record
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>
      {canEdit && (
        <Card title="Upload documents">
          <Form method="post" encType="multipart/form-data" className="space-y-3" preventScrollReset>
            <input
              name="files"
              type="file"
              multiple
              required
              className="block w-full text-sm text-slate-600 file:mr-3 file:rounded-md file:border-0 file:bg-emerald-50 file:px-3 file:py-2 file:text-sm file:font-medium file:text-emerald-800"
            />
            <select name="category" className={inputClass} defaultValue="Drawings" aria-label="Category">
              {DOC_CATEGORIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
            <button type="submit" className={btn("primary", "w-full")} disabled={busy}>
              {busy ? "Uploading…" : "Upload"}
            </button>
            <p className="text-xs text-slate-500">Invited bidders see new documents once they have accepted the NDA.</p>
          </Form>
        </Card>
      )}
    </div>
  );
}
