import type { ActionFunctionArgs, LoaderFunctionArgs } from "@remix-run/node";
import { Form, useActionData, useLoaderData, useNavigation } from "@remix-run/react";
import { useState } from "react";

import { hasNdaAccess, inviteFor } from "~/powerbid/access";
import { btn, Card, inputClass, labelClass, Notice } from "~/powerbid/components/ui";
import { logActivity, mutate, newId } from "~/powerbid/db.server";
import { dateTime, money, perWatt } from "~/powerbid/format";
import { requireProject } from "~/powerbid/project.server";
import type { Bid } from "~/powerbid/types";

export async function loader({ request, params }: LoaderFunctionArgs) {
  const { user, db, project } = await requireProject(request, params.id);
  const invite = inviteFor(db, user, project.id);
  if (!invite) throw new Response("Not found", { status: 404 });
  const bid = db.bids.find((b) => b.projectId === project.id && b.contractorOrgId === user.orgId) ?? null;
  return {
    project: { id: project.id, status: project.status, capacityKw: project.capacityKw, sovItems: project.sovItems, ndaText: project.ndaText, ndaRequired: project.ndaRequired },
    invite,
    ndaOk: hasNdaAccess(db, user, project),
    bid,
  };
}

export async function action({ request, params }: ActionFunctionArgs) {
  const { user, project } = await requireProject(request, params.id);
  if (user.role !== "contractor") throw new Response("Only invited bidders can bid.", { status: 403 });
  const form = await request.formData();
  const intent = form.get("intent");

  return mutate((db) => {
    const invite = db.invites.find((i) => i.projectId === project.id && i.contractorOrgId === user.orgId);
    if (!invite) throw new Response("Not invited", { status: 404 });
    const now = new Date().toISOString();

    if (intent === "acceptNda") {
      invite.ndaAcceptedAt = now;
      invite.ndaAcceptedBy = user.id;
      if (invite.status === "declined") invite.status = "invited";
      logActivity(db, project.id, user.id, "Accepted project NDA");
      return { ok: true };
    }
    if (intent === "decline") {
      invite.status = "declined";
      logActivity(db, project.id, user.id, "Declined to bid");
      return { ok: true };
    }
    if (intent === "submitBid") {
      if (project.status !== "bidding") return { error: "Bidding is closed for this project." };
      if (project.ndaRequired && !invite.ndaAcceptedAt) return { error: "Accept the NDA first." };
      const lines = project.sovItems.map((item) => ({
        sovItemId: item.id,
        amount: Math.max(0, Math.round(Number(String(form.get(`amt_${item.id}`) ?? "").replace(/[$,\s]/g, "")) || 0)),
        note: String(form.get(`note_${item.id}`) ?? "").trim() || undefined,
      }));
      const total = lines.reduce((s, l) => s + l.amount, 0);
      if (total <= 0) return { error: "Enter pricing for at least one line item." };
      const scheduleWeeks = Number(form.get("scheduleWeeks")) || 0;
      if (scheduleWeeks <= 0) return { error: "Enter your proposed schedule in weeks." };

      const existing = db.bids.find((b) => b.projectId === project.id && b.contractorOrgId === user.orgId);
      const bid: Bid = {
        id: existing?.id ?? newId("bid"),
        projectId: project.id,
        contractorOrgId: user.orgId,
        submittedAt: now,
        submittedBy: user.id,
        revision: (existing?.revision ?? 0) + 1,
        lines,
        total,
        scheduleWeeks,
        validDays: Number(form.get("validDays")) || 60,
        exclusions: String(form.get("exclusions") ?? "").trim(),
        clarifications: String(form.get("clarifications") ?? "").trim(),
      };
      db.bids = db.bids.filter((b) => b.id !== bid.id).concat(bid);
      invite.status = "submitted";
      logActivity(db, project.id, user.id, existing ? `Bid revised (rev ${bid.revision})` : "Bid submitted");
      return { ok: true, submitted: true };
    }
    return { error: "Unknown action" };
  });
}

export default function SubmitBid() {
  const { project, invite, ndaOk, bid } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const busy = useNavigation().state === "submitting";
  const open = project.status === "bidding";

  const [amounts, setAmounts] = useState<Record<string, string>>(() =>
    Object.fromEntries(project.sovItems.map((i) => [i.id, String(bid?.lines.find((l) => l.sovItemId === i.id)?.amount ?? "")]))
  );
  const total = Object.values(amounts).reduce((s, v) => s + (Number(v.replace(/[$,\s]/g, "")) || 0), 0);

  if (!ndaOk) {
    return (
      <Card title="Project NDA" className="max-w-3xl">
        <p className="whitespace-pre-line rounded-md bg-slate-50 p-4 text-sm text-slate-700">{project.ndaText}</p>
        <p className="mt-3 text-sm text-slate-600">Accept to unlock project documents and the bid form. Your acceptance is time-stamped and recorded.</p>
        <div className="mt-4 flex gap-2">
          <Form method="post">
            <input type="hidden" name="intent" value="acceptNda" />
            <button type="submit" className={btn("primary")}>
              I accept the NDA
            </button>
          </Form>
          {invite.status !== "declined" && (
            <Form method="post">
              <input type="hidden" name="intent" value="decline" />
              <button type="submit" className={btn("ghost")}>
                Decline to bid
              </button>
            </Form>
          )}
        </div>
        {invite.status === "declined" && <p className="mt-3 text-sm text-rose-700">You declined this invitation. Accepting the NDA re-opens it.</p>}
      </Card>
    );
  }

  return (
    <Form method="post" className="space-y-6" preventScrollReset>
      <input type="hidden" name="intent" value="submitBid" />
      {result && "error" in result && <Notice tone="warn">{result.error}</Notice>}
      {result && "submitted" in result && <Notice tone="success">Bid received. You can revise it until bidding closes.</Notice>}
      {bid && !result && (
        <Notice>
          Revision {bid.revision} submitted {dateTime(bid.submittedAt)}. {open ? "Submitting again replaces it." : "Bidding is closed."}
        </Notice>
      )}
      {!open && !bid && <Notice tone="warn">Bidding is closed for this project.</Notice>}

      <Card title="Schedule of values" bodyClass="">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase tracking-wider text-slate-500">
              <tr>
                <th className="w-12 px-4 py-2 font-medium">#</th>
                <th className="px-4 py-2 font-medium">Line item</th>
                <th className="w-44 px-4 py-2 text-right font-medium">Amount (USD)</th>
                <th className="px-4 py-2 font-medium">Note / qualification</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {project.sovItems.map((item) => (
                <tr key={item.id}>
                  <td className="px-4 py-2 tabular-nums text-slate-400">{item.code}</td>
                  <td className="px-4 py-2 text-slate-800">{item.description}</td>
                  <td className="px-4 py-2">
                    <input
                      name={`amt_${item.id}`}
                      inputMode="decimal"
                      value={amounts[item.id]}
                      onChange={(e) => setAmounts((a) => ({ ...a, [item.id]: e.target.value }))}
                      disabled={!open}
                      className={`${inputClass} text-right tabular-nums`}
                      placeholder="0"
                      aria-label={`${item.description} amount`}
                    />
                  </td>
                  <td className="px-4 py-2">
                    <input
                      name={`note_${item.id}`}
                      defaultValue={bid?.lines.find((l) => l.sovItemId === item.id)?.note ?? ""}
                      disabled={!open}
                      className={inputClass}
                      aria-label={`${item.description} note`}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot className="bg-slate-50 font-semibold">
              <tr>
                <td />
                <td className="px-4 py-3 text-slate-900">Total base bid</td>
                <td className="px-4 py-3 text-right tabular-nums text-slate-900">{money(total)}</td>
                <td className="px-4 py-3 text-sm font-normal text-slate-600">{perWatt(total, project.capacityKw)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </Card>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Terms">
          <div className="space-y-4">
            <div>
              <label className={labelClass} htmlFor="scheduleWeeks">Construction duration (weeks) *</label>
              <input id="scheduleWeeks" name="scheduleWeeks" type="number" min="1" defaultValue={bid?.scheduleWeeks ?? ""} disabled={!open} className={inputClass} />
            </div>
            <div>
              <label className={labelClass} htmlFor="validDays">Bid valid for (days)</label>
              <input id="validDays" name="validDays" type="number" min="1" defaultValue={bid?.validDays ?? 60} disabled={!open} className={inputClass} />
            </div>
          </div>
        </Card>
        <Card title="Exclusions">
          <textarea name="exclusions" rows={6} defaultValue={bid?.exclusions ?? ""} disabled={!open} className={inputClass} aria-label="Exclusions" placeholder="Items not included in your price…" />
        </Card>
        <Card title="Clarifications">
          <textarea name="clarifications" rows={6} defaultValue={bid?.clarifications ?? ""} disabled={!open} className={inputClass} aria-label="Clarifications" placeholder="Assumptions, alternates, qualifications…" />
        </Card>
      </div>

      {open && (
        <div className="flex items-center justify-end gap-3">
          <span className="text-sm text-slate-600">Your bid is visible only to Bloom and the project owner.</span>
          <button type="submit" className={btn("primary")} disabled={busy}>
            {busy ? "Submitting…" : bid ? "Submit revised bid" : "Submit bid"}
          </button>
        </div>
      )}
    </Form>
  );
}
