import type { ActionFunctionArgs, LoaderFunctionArgs, MetaFunction } from "@remix-run/node";
import { redirect } from "@remix-run/node";
import { Form, useActionData, useLoaderData, useNavigation } from "@remix-run/react";

import { requireUser } from "~/powerbid/auth.server";
import { btn, Card, inputClass, labelClass, Notice, PageHeader } from "~/powerbid/components/ui";
import { getDb, logActivity, mutate, newId } from "~/powerbid/db.server";
import { nextProjectCode } from "~/powerbid/queries.server";
import { DEFAULT_NDA, defaultSovItems } from "~/powerbid/seed";
import type { DocCategory, Program, Project } from "~/powerbid/types";
import { DOC_CATEGORIES, PROGRAM_LABEL } from "~/powerbid/types";
import { parseUploadForm, storeFiles } from "~/powerbid/uploads.server";

export const meta: MetaFunction = () => [{ title: "Submit a project · PowerBid" }];

export async function loader({ request }: LoaderFunctionArgs) {
  const user = await requireUser(request, ["admin", "owner"]);
  const db = getDb();
  return {
    user,
    owners: db.orgs.filter((o) => o.type === "owner").map((o) => ({ id: o.id, name: o.name })),
    ahjs: [...new Set(db.projects.map((p) => p.ahj))].sort(),
  };
}

export async function action({ request }: ActionFunctionArgs) {
  const user = await requireUser(request, ["admin", "owner"]);
  const form = await parseUploadForm(request);
  const s = (k: string) => String(form.get(k) ?? "").trim();

  const errors: Record<string, string> = {};
  const capacityKw = Number(s("capacityKw"));
  const ownerOrgId = user.role === "owner" ? user.orgId : s("ownerOrgId");
  if (!s("name")) errors.name = "Project name is required.";
  if (!ownerOrgId) errors.ownerOrgId = "Choose the owner.";
  if (!s("ahj")) errors.ahj = "AHJ is required for pricing analytics.";
  if (!capacityKw || capacityKw <= 0) errors.capacityKw = "Enter system size in kW.";
  if (!s("bidDueDate")) errors.bidDueDate = "Bid due date is required.";
  if (Object.keys(errors).length) return { errors };

  const id = newId("prj");
  const docs = await storeFiles(form.getAll("files"), id, (s("docCategory") || "Other") as DocCategory, user.id);

  mutate((db) => {
    const project: Project = {
      id,
      code: nextProjectCode(db),
      name: s("name"),
      ownerOrgId,
      program: (s("program") || "bloom_led") as Program,
      siteAddress: s("siteAddress"),
      city: s("city"),
      state: s("state").toUpperCase(),
      ahj: s("ahj"),
      capacityKw,
      description: s("description"),
      bidDueDate: s("bidDueDate"),
      targetCod: s("targetCod"),
      status: "submitted",
      createdAt: new Date().toISOString(),
      createdBy: user.id,
      ndaRequired: true,
      ndaText: DEFAULT_NDA,
      sovItems: defaultSovItems(),
    };
    db.projects.push(project);
    db.documents.push(...docs);
    logActivity(db, id, user.id, "Project submitted to Bloom");
    if (docs.length) logActivity(db, id, user.id, `Uploaded ${docs.length} document(s)`);
  });

  return redirect(`/portal/projects/${id}`);
}

export default function NewProject() {
  const { user, owners, ahjs } = useLoaderData<typeof loader>();
  const data = useActionData<typeof action>();
  const errors: Record<string, string> = data?.errors ?? {};
  const busy = useNavigation().state === "submitting";

  const err = (k: string) => errors[k] && <p className="mt-1 text-xs text-rose-600">{errors[k]}</p>;

  return (
    <>
      <PageHeader
        eyebrow="New project"
        title="Submit a project"
        subtitle="Bloom reviews the project, sets the bid form, and sends a private RFP to vetted GCs / EPCs."
      />
      <Form method="post" encType="multipart/form-data" className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card title="Project">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className={labelClass} htmlFor="name">Project name *</label>
                <input id="name" name="name" className={inputClass} placeholder="e.g. Northwind SJC-04 Data Center" />
                {err("name")}
              </div>
              {user.role === "admin" ? (
                <div>
                  <label className={labelClass} htmlFor="ownerOrgId">Owner / customer *</label>
                  <select id="ownerOrgId" name="ownerOrgId" className={inputClass} defaultValue="">
                    <option value="" disabled>Select owner…</option>
                    {owners.map((o) => (
                      <option key={o.id} value={o.id}>{o.name}</option>
                    ))}
                  </select>
                  {err("ownerOrgId")}
                </div>
              ) : null}
              <div>
                <label className={labelClass} htmlFor="program">Program</label>
                <select id="program" name="program" className={inputClass} defaultValue="bloom_led">
                  {(Object.keys(PROGRAM_LABEL) as Program[]).map((p) => (
                    <option key={p} value={p}>{PROGRAM_LABEL[p]}</option>
                  ))}
                </select>
                <p className="mt-1 text-xs text-slate-500">Bloom-Led: Bloom awards. Supply &amp; Consult: you pick the winning bid.</p>
              </div>
              <div>
                <label className={labelClass} htmlFor="capacityKw">System size (kW) *</label>
                <input id="capacityKw" name="capacityKw" type="number" min="1" step="1" className={inputClass} placeholder="1000" />
                {err("capacityKw")}
              </div>
              <div className="sm:col-span-2">
                <label className={labelClass} htmlFor="description">Scope description</label>
                <textarea id="description" name="description" rows={4} className={inputClass} placeholder="Site conditions, tie-ins, special requirements…" />
              </div>
            </div>
          </Card>

          <Card title="Site">
            <div className="grid gap-4 sm:grid-cols-6">
              <div className="sm:col-span-6">
                <label className={labelClass} htmlFor="siteAddress">Street address</label>
                <input id="siteAddress" name="siteAddress" className={inputClass} />
              </div>
              <div className="sm:col-span-3">
                <label className={labelClass} htmlFor="city">City</label>
                <input id="city" name="city" className={inputClass} />
              </div>
              <div className="sm:col-span-1">
                <label className={labelClass} htmlFor="state">State</label>
                <input id="state" name="state" maxLength={2} className={inputClass} placeholder="CA" />
              </div>
              <div className="sm:col-span-6">
                <label className={labelClass} htmlFor="ahj">Authority having jurisdiction (AHJ) *</label>
                <input id="ahj" name="ahj" list="ahj-list" className={inputClass} placeholder="City of San Jose, CA" />
                <datalist id="ahj-list">
                  {ahjs.map((a) => (
                    <option key={a} value={a} />
                  ))}
                </datalist>
                <p className="mt-1 text-xs text-slate-500">Used to compare SOV pricing across projects in the same jurisdiction.</p>
                {err("ahj")}
              </div>
            </div>
          </Card>
        </div>

        <div className="space-y-6">
          <Card title="Schedule">
            <div className="space-y-4">
              <div>
                <label className={labelClass} htmlFor="bidDueDate">Bids due *</label>
                <input id="bidDueDate" name="bidDueDate" type="date" className={inputClass} />
                {err("bidDueDate")}
              </div>
              <div>
                <label className={labelClass} htmlFor="targetCod">Target commercial operation date</label>
                <input id="targetCod" name="targetCod" type="date" className={inputClass} />
              </div>
            </div>
          </Card>
          <Card title="Documents">
            <div className="space-y-3">
              <input
                name="files"
                type="file"
                multiple
                className="block w-full text-sm text-slate-600 file:mr-3 file:rounded-md file:border-0 file:bg-emerald-50 file:px-3 file:py-2 file:text-sm file:font-medium file:text-emerald-800 hover:file:bg-emerald-100"
              />
              <div>
                <label className={labelClass} htmlFor="docCategory">Category</label>
                <select id="docCategory" name="docCategory" className={inputClass} defaultValue="Drawings">
                  {DOC_CATEGORIES.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </div>
              <p className="text-xs text-slate-500">Up to 25 MB per file. You can add more from the project page.</p>
            </div>
          </Card>
          <Notice>Documents are only visible to invited bidders after they accept the project NDA.</Notice>
          <button type="submit" className={btn("primary", "w-full")} disabled={busy}>
            {busy ? "Submitting…" : "Submit to Bloom"}
          </button>
        </div>
      </Form>
    </>
  );
}
