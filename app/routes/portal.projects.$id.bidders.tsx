import type { ActionFunctionArgs, LoaderFunctionArgs } from "@remix-run/node";
import { Form, useLoaderData } from "@remix-run/react";

import { Badge, btn, Card, Empty, Notice } from "~/powerbid/components/ui";
import { logActivity, mutate, newId } from "~/powerbid/db.server";
import { dateTime } from "~/powerbid/format";
import { requireProject } from "~/powerbid/project.server";
import type { Database, Org, Project } from "~/powerbid/types";

/** Why a contractor can't be invited to this project, or null if they can. */
function ineligibleReason(org: Org, project: Project): string | null {
  if (!org.vetted) return "Prequalification not complete";
  if (project.program === "bloom_led" && !org.msaSigned) return "Bloom MSA not signed (required for Bloom-Led)";
  if (project.program === "bloom_led" && !org.certifiedInstaller) return "Not a Certified Installer";
  return null;
}

function contractors(db: Database) {
  return db.orgs.filter((o) => o.type === "contractor");
}

export async function loader({ request, params }: LoaderFunctionArgs) {
  const { user, db, project } = await requireProject(request, params.id);
  if (user.role === "contractor") throw new Response("Not found", { status: 404 });
  const invites = db.invites.filter((i) => i.projectId === project.id);
  const invited = invites.map((i) => {
    const org = db.orgs.find((o) => o.id === i.contractorOrgId)!;
    return { ...i, orgName: org.name, hasBid: db.bids.some((b) => b.projectId === project.id && b.contractorOrgId === org.id) };
  });
  const available = contractors(db)
    .filter((o) => !invites.some((i) => i.contractorOrgId === o.id))
    .map((o) => ({ ...o, reason: ineligibleReason(o, project), local: o.regions?.includes(project.state) ?? false }))
    .sort((a, b) => Number(!!a.reason) - Number(!!b.reason) || Number(b.local) - Number(a.local));
  return { isAdmin: user.role === "admin", project, invited, available };
}

export async function action({ request, params }: ActionFunctionArgs) {
  const { user, project } = await requireProject(request, params.id);
  if (user.role !== "admin") throw new Response("Only Bloom admins manage bidders.", { status: 403 });
  const form = await request.formData();
  const intent = form.get("intent");

  mutate((db) => {
    const p = db.projects.find((x) => x.id === project.id)!;
    if (intent === "invite") {
      if (p.status === "awarded" || p.status === "leveling") throw new Response("Bidding is closed.", { status: 400 });
      const ids = form.getAll("orgId").map(String);
      const orgs = contractors(db).filter(
        (o) => ids.includes(o.id) && !ineligibleReason(o, p) && !db.invites.some((i) => i.projectId === p.id && i.contractorOrgId === o.id)
      );
      if (!orgs.length) return;
      const now = new Date().toISOString();
      for (const o of orgs) {
        db.invites.push({ id: newId("inv"), projectId: p.id, contractorOrgId: o.id, invitedAt: now, invitedBy: user.id, status: "invited" });
      }
      if (p.status === "submitted") {
        p.status = "bidding";
        p.publishedAt = now;
        logActivity(db, p.id, user.id, `RFP published to ${orgs.length} invited bidder(s): ${orgs.map((o) => o.name).join(", ")}`);
      } else {
        logActivity(db, p.id, user.id, `Invited ${orgs.map((o) => o.name).join(", ")}`);
      }
    } else if (intent === "uninvite") {
      const inviteId = String(form.get("inviteId"));
      const inv = db.invites.find((i) => i.id === inviteId && i.projectId === p.id);
      if (!inv || db.bids.some((b) => b.projectId === p.id && b.contractorOrgId === inv.contractorOrgId)) return;
      db.invites = db.invites.filter((i) => i.id !== inviteId);
      logActivity(db, p.id, user.id, `Invitation withdrawn: ${db.orgs.find((o) => o.id === inv.contractorOrgId)?.name}`);
    }
  });
  return { ok: true };
}

export default function Bidders() {
  const { isAdmin, project, invited, available } = useLoaderData<typeof loader>();
  const canInvite = isAdmin && (project.status === "submitted" || project.status === "bidding");

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card title={`Invited bidders (${invited.length})`} bodyClass="">
        {invited.length === 0 ? (
          <div className="p-5">
            <Empty>No bidders invited yet.</Empty>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {invited.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center gap-3 px-5 py-3 text-sm">
                <div className="min-w-0 flex-1">
                  <div className="font-medium text-slate-900">{i.orgName}</div>
                  <div className="text-xs text-slate-500">
                    Invited {dateTime(i.invitedAt)}
                    {i.ndaAcceptedAt && ` · NDA accepted ${dateTime(i.ndaAcceptedAt)}`}
                  </div>
                </div>
                {i.hasBid ? (
                  <Badge className="bg-emerald-50 text-emerald-800 ring-emerald-200">Bid submitted</Badge>
                ) : i.status === "declined" ? (
                  <Badge className="bg-rose-50 text-rose-700 ring-rose-200">Declined</Badge>
                ) : i.ndaAcceptedAt ? (
                  <Badge className="bg-sky-50 text-sky-800 ring-sky-200">NDA accepted</Badge>
                ) : (
                  <Badge>Awaiting NDA</Badge>
                )}
                {isAdmin && !i.hasBid && project.status !== "awarded" && (
                  <Form method="post" preventScrollReset>
                    <input type="hidden" name="intent" value="uninvite" />
                    <input type="hidden" name="inviteId" value={i.id} />
                    <button className="cursor-pointer text-xs text-slate-500 hover:text-rose-700" type="submit">
                      Withdraw
                    </button>
                  </Form>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>

      {canInvite ? (
        <Card title={project.status === "submitted" ? "Invite bidders & publish RFP" : "Invite more bidders"}>
          {available.length === 0 ? (
            <Empty>Every contractor in the directory is already invited.</Empty>
          ) : (
            <Form method="post" className="space-y-3" preventScrollReset>
              <input type="hidden" name="intent" value="invite" />
              <p className="text-sm text-slate-600">
                Invite-only: these companies are the only ones who will ever see this project.
                {project.program === "bloom_led" && " Bloom-Led projects require a signed Bloom MSA and Certified Installer status."}
              </p>
              <ul className="divide-y divide-slate-100 rounded-md border border-slate-200">
                {available.map((o) => (
                  <li key={o.id}>
                    <label className={`flex items-start gap-3 px-4 py-3 text-sm ${o.reason ? "opacity-60" : "cursor-pointer hover:bg-slate-50"}`}>
                      <input type="checkbox" name="orgId" value={o.id} disabled={!!o.reason} defaultChecked={!o.reason && o.local} className="mt-1" />
                      <span className="min-w-0 flex-1">
                        <span className="font-medium text-slate-900">{o.name}</span>
                        <span className="mt-0.5 flex flex-wrap gap-1.5">
                          {o.local && <Badge className="bg-emerald-50 text-emerald-800 ring-emerald-200">Works in {project.state}</Badge>}
                          {o.certifiedInstaller && <Badge>Certified Installer</Badge>}
                          {o.msaSigned && <Badge>MSA signed</Badge>}
                          <span className="text-xs text-slate-500">Regions: {o.regions?.join(", ")}</span>
                        </span>
                        {o.reason && <span className="mt-1 block text-xs text-rose-700">{o.reason}</span>}
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
              <button type="submit" className={btn("primary")}>
                {project.status === "submitted" ? "Send private RFP" : "Send invitations"}
              </button>
            </Form>
          )}
        </Card>
      ) : (
        <Notice>
          {isAdmin ? "Bidding is closed, so no more bidders can be invited." : "Bloom selects and invites vetted bidders for your project."}
        </Notice>
      )}
    </div>
  );
}
