import type { ActionFunctionArgs, LoaderFunctionArgs } from "@remix-run/node";
import { Form, Link, useLoaderData } from "@remix-run/react";

import { inviteFor } from "~/powerbid/access";
import { btn, Card, DefinitionList, inputClass, Notice } from "~/powerbid/components/ui";
import { logActivity, mutate, newId } from "~/powerbid/db.server";
import { capacity, dateTime, money, perWatt, shortDate } from "~/powerbid/format";
import { requireProject } from "~/powerbid/project.server";
import { orgName, userName } from "~/powerbid/queries.server";
import { PROGRAM_LABEL } from "~/powerbid/types";

export async function loader({ request, params }: LoaderFunctionArgs) {
  const { user, db, project } = await requireProject(request, params.id);
  const bids = db.bids.filter((b) => b.projectId === project.id);
  const awarded = bids.find((b) => b.id === project.awardedBidId);
  const invite = inviteFor(db, user, project.id);
  return {
    user,
    project,
    ownerName: orgName(db, project.ownerOrgId),
    createdByName: userName(db, project.createdBy),
    bidCount: bids.length,
    inviteCount: db.invites.filter((i) => i.projectId === project.id).length,
    sovLocked: bids.length > 0 || project.status === "awarded",
    invite: invite ?? null,
    award: awarded
      ? {
          // Bidders never learn who else bid or won.
          contractor: user.role === "contractor" && awarded.contractorOrgId !== user.orgId ? null : orgName(db, awarded.contractorOrgId),
          isMine: user.role === "contractor" && awarded.contractorOrgId === user.orgId,
          total: user.role === "contractor" && awarded.contractorOrgId !== user.orgId ? null : awarded.total,
          by: userName(db, project.awardedBy ?? ""),
        }
      : null,
  };
}

export async function action({ request, params }: ActionFunctionArgs) {
  const { user, project } = await requireProject(request, params.id);
  if (user.role !== "admin") throw new Response("Only Bloom admins can change project setup.", { status: 403 });
  const form = await request.formData();
  const intent = form.get("intent");

  mutate((db) => {
    const p = db.projects.find((x) => x.id === project.id)!;
    const hasBids = db.bids.some((b) => b.projectId === p.id);

    if (intent === "saveSov") {
      if (hasBids) throw new Response("The bid form is locked once bids arrive.", { status: 400 });
      const codes = form.getAll("code").map(String);
      const descriptions = form.getAll("description").map(String);
      const ids = form.getAll("itemId").map(String);
      const remove = new Set(form.getAll("remove").map(String));
      p.sovItems = ids
        .map((id, i) => ({ id: id || newId("sov"), code: codes[i].trim(), description: descriptions[i].trim() }))
        .filter((item, i) => item.description && !remove.has(ids[i]));
      logActivity(db, p.id, user.id, `Bid form updated (${p.sovItems.length} SOV line items)`);
    } else if (intent === "saveNda") {
      p.ndaRequired = form.get("ndaRequired") === "on";
      p.ndaText = String(form.get("ndaText") ?? "").trim() || p.ndaText;
      logActivity(db, p.id, user.id, p.ndaRequired ? "Project NDA updated" : "Project NDA turned off");
    } else if (intent === "closeBidding" && p.status === "bidding") {
      p.status = "leveling";
      logActivity(db, p.id, user.id, "Bidding closed; moved to leveling");
    } else if (intent === "reopenBidding" && p.status === "leveling") {
      p.status = "bidding";
      logActivity(db, p.id, user.id, "Bidding reopened");
    }
  });
  return { ok: true };
}

export default function ProjectOverview() {
  const { user, project, ownerName, createdByName, bidCount, inviteCount, sovLocked, invite, award } = useLoaderData<typeof loader>();
  const base = `/portal/projects/${project.id}`;
  const isAdmin = user.role === "admin";

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="space-y-6 lg:col-span-2">
        <NextStep />

        <Card title="Project details">
          <DefinitionList
            items={[
              ["Owner / customer", ownerName],
              ["Program", PROGRAM_LABEL[project.program]],
              ["Site", [project.siteAddress, project.city, project.state].filter(Boolean).join(", ") || "—"],
              ["AHJ", project.ahj],
              ["System size", capacity(project.capacityKw)],
              ["Bids due", shortDate(project.bidDueDate)],
              ["Target COD", shortDate(project.targetCod)],
              ["Submitted", `${dateTime(project.createdAt)} by ${createdByName}`],
            ]}
          />
          {project.description && <p className="mt-5 whitespace-pre-line border-t border-slate-100 pt-4 text-sm text-slate-700">{project.description}</p>}
        </Card>

        <Card
          title="Bid form – schedule of values"
          actions={sovLocked ? <span className="text-xs text-slate-500">Locked: bids received</span> : isAdmin && <span className="text-xs text-slate-500">Editable until the first bid arrives</span>}
        >
          {isAdmin && !sovLocked ? (
            <Form method="post" className="space-y-2" preventScrollReset>
              <input type="hidden" name="intent" value="saveSov" />
              <div className="grid grid-cols-[4rem_1fr_4rem] gap-2 text-xs font-medium text-slate-500">
                <span>Code</span>
                <span>Description</span>
                <span className="text-center">Remove</span>
              </div>
              {[...project.sovItems, { id: "", code: String(project.sovItems.length + 1).padStart(2, "0"), description: "" }].map((item, i) => (
                <div key={item.id || `new-${i}`} className="grid grid-cols-[4rem_1fr_4rem] items-center gap-2">
                  <input type="hidden" name="itemId" value={item.id} />
                  <input name="code" defaultValue={item.code} className={inputClass} aria-label="Code" />
                  <input name="description" defaultValue={item.description} placeholder={item.id ? "" : "Add a line item…"} className={inputClass} aria-label="Description" />
                  <div className="text-center">{item.id && <input type="checkbox" name="remove" value={item.id} aria-label={`Remove ${item.description}`} />}</div>
                </div>
              ))}
              <div className="pt-2">
                <button type="submit" className={btn("secondary")}>
                  Save bid form
                </button>
              </div>
            </Form>
          ) : (
            <ol className="divide-y divide-slate-100 text-sm">
              {project.sovItems.map((item) => (
                <li key={item.id} className="flex gap-3 py-1.5">
                  <span className="w-8 tabular-nums text-slate-400">{item.code}</span>
                  <span className="text-slate-800">{item.description}</span>
                </li>
              ))}
            </ol>
          )}
        </Card>
      </div>

      <div className="space-y-6">
        <Card title="At a glance">
          <DefinitionList
            items={[
              ["Invited bidders", user.role === "contractor" ? "Private" : inviteCount],
              ["Bids received", user.role === "contractor" ? "Private" : bidCount],
              ["NDA", project.ndaRequired ? "Required before documents" : "Not required"],
            ]}
          />
        </Card>

        {isAdmin && (
          <Card title="Project NDA">
            <Form method="post" className="space-y-3" preventScrollReset>
              <input type="hidden" name="intent" value="saveNda" />
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="ndaRequired" defaultChecked={project.ndaRequired} /> Require NDA before bidders see documents
              </label>
              <textarea name="ndaText" rows={6} defaultValue={project.ndaText} className={inputClass} aria-label="NDA text" />
              <button type="submit" className={btn("secondary")}>
                Save NDA
              </button>
            </Form>
          </Card>
        )}

        {user.role === "contractor" && invite && (
          <Card title="Your invitation">
            <DefinitionList
              items={[
                ["Invited", dateTime(invite.invitedAt)],
                ["NDA", invite.ndaAcceptedAt ? `Accepted ${dateTime(invite.ndaAcceptedAt)}` : project.ndaRequired ? "Not yet accepted" : "Not required"],
                ["Status", invite.status === "submitted" ? "Bid submitted" : invite.status === "declined" ? "Declined" : "Invited"],
              ]}
            />
          </Card>
        )}
      </div>
    </div>
  );

  function NextStep() {
    if (project.status === "awarded" && award) {
      return (
        <Notice tone="success">
          <div className="font-semibold">
            {award.isMine
              ? "Congratulations — your company was awarded this project."
              : award.contractor
                ? `Awarded to ${award.contractor}`
                : "This project has been awarded to another bidder. Thank you for bidding."}
          </div>
          <div className="mt-1">
            {award.total !== null && (
              <>
                {money(award.total)} ({perWatt(award.total, project.capacityKw)}) ·{" "}
              </>
            )}
            {shortDate(project.awardedAt)}
            {user.role !== "contractor" && <> by {award.by}</>}
            {user.role !== "contractor" && project.awardNote && <> · “{project.awardNote}”</>}
          </div>
        </Notice>
      );
    }
    if (user.role === "contractor") {
      if (invite?.status === "submitted") {
        return (
          <Notice tone="success">
            Your bid is in. You can revise it until bidding closes. <Link className="font-medium underline" to={`${base}/bid`}>View your bid</Link>
          </Notice>
        );
      }
      if (project.status !== "bidding") return <Notice>Bidding is closed for this project.</Notice>;
      return (
        <Notice tone="warn">
          {invite?.ndaAcceptedAt || !project.ndaRequired ? "You're cleared to bid." : "Accept the project NDA to unlock documents and the bid form."}{" "}
          <Link className="font-medium underline" to={`${base}/bid`}>
            {invite?.ndaAcceptedAt || !project.ndaRequired ? "Go to bid form" : "Review NDA"}
          </Link>
        </Notice>
      );
    }
    if (project.status === "submitted") {
      return isAdmin ? (
        <Notice tone="warn">
          <span className="font-semibold">Next step:</span> review the bid form and NDA below, then{" "}
          <Link className="font-medium underline" to={`${base}/bidders`}>
            invite bidders and publish the RFP
          </Link>
          .
        </Notice>
      ) : (
        <Notice>Bloom is reviewing your project and will publish the RFP to vetted contractors.</Notice>
      );
    }
    if (project.status === "bidding") {
      return (
        <Notice>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span>
              Out to bid: <strong>{bidCount}</strong> of <strong>{inviteCount}</strong> bidders have submitted. Bids due {shortDate(project.bidDueDate)}.
            </span>
            {isAdmin && (
              <Form method="post" preventScrollReset>
                <input type="hidden" name="intent" value="closeBidding" />
                <button type="submit" className={btn("primary")} disabled={bidCount === 0}>
                  Close bidding &amp; level
                </button>
              </Form>
            )}
          </div>
        </Notice>
      );
    }
    // leveling
    const ownerAwards = project.program === "supply_consult";
    return (
      <Notice tone="warn">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span>
            Bidding closed with {bidCount} bids.{" "}
            {ownerAwards ? "The customer selects the winning bid (Supply & Consult)." : "Bloom levels and awards (Bloom-Led Install)."}{" "}
            <Link className="font-medium underline" to={`${base}/leveling`}>
              Open bid leveling
            </Link>
          </span>
          {isAdmin && (
            <Form method="post" preventScrollReset>
              <input type="hidden" name="intent" value="reopenBidding" />
              <button type="submit" className={btn("secondary")}>
                Reopen bidding
              </button>
            </Form>
          )}
        </div>
      </Notice>
    );
  }
}
