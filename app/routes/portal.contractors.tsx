import type { ActionFunctionArgs, LoaderFunctionArgs, MetaFunction } from "@remix-run/node";
import { Form, useLoaderData } from "@remix-run/react";

import { requireUser } from "~/powerbid/auth.server";
import { Badge, btn, Card, inputClass, labelClass, PageHeader } from "~/powerbid/components/ui";
import { getDb, mutate, newId } from "~/powerbid/db.server";
import { money, shortDate } from "~/powerbid/format";

export const meta: MetaFunction = () => [{ title: "Contractors · PowerBid" }];

export async function loader({ request }: LoaderFunctionArgs) {
  await requireUser(request, ["admin"]);
  const db = getDb();
  const contractors = db.orgs
    .filter((o) => o.type === "contractor")
    .map((o) => {
      const invites = db.invites.filter((i) => i.contractorOrgId === o.id);
      const bids = db.bids.filter((b) => b.contractorOrgId === o.id);
      const wins = db.projects.filter((p) => bids.some((b) => b.id === p.awardedBidId));
      return {
        ...o,
        invited: invites.length,
        bids: bids.length,
        wins: wins.length,
        wonValue: wins.reduce((s, p) => s + (bids.find((b) => b.id === p.awardedBidId)?.total ?? 0), 0),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
  return { contractors };
}

export async function action({ request }: ActionFunctionArgs) {
  await requireUser(request, ["admin"]);
  const form = await request.formData();
  const intent = form.get("intent");
  const s = (k: string) => String(form.get(k) ?? "").trim();

  mutate((db) => {
    if (intent === "add") {
      if (!s("name")) return;
      db.orgs.push({
        id: newId("org"),
        name: s("name"),
        type: "contractor",
        contactName: s("contactName"),
        email: s("email"),
        regions: s("regions").toUpperCase().split(/[\s,]+/).filter(Boolean),
        certifiedInstaller: false,
        msaSigned: false,
        vetted: false,
      });
      return;
    }
    const org = db.orgs.find((o) => o.id === s("orgId") && o.type === "contractor");
    if (!org) return;
    if (intent === "toggleVetted") org.vetted = !org.vetted;
    if (intent === "toggleCertified") org.certifiedInstaller = !org.certifiedInstaller;
    if (intent === "toggleMsa") {
      org.msaSigned = !org.msaSigned;
      org.msaSignedAt = org.msaSigned ? new Date().toISOString().slice(0, 10) : undefined;
    }
  });
  return { ok: true };
}

function Toggle({ orgId, intent, on, label }: { orgId: string; intent: string; on: boolean; label: string }) {
  return (
    <Form method="post" preventScrollReset>
      <input type="hidden" name="orgId" value={orgId} />
      <input type="hidden" name="intent" value={intent} />
      <button
        type="submit"
        title={`Toggle ${label}`}
        className={`cursor-pointer rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${
          on ? "bg-emerald-50 text-emerald-800 ring-emerald-200" : "bg-slate-50 text-slate-500 ring-slate-200"
        }`}
      >
        {on ? "Yes" : "No"}
      </button>
    </Form>
  );
}

export default function Contractors() {
  const { contractors } = useLoaderData<typeof loader>();
  return (
    <>
      <PageHeader
        title="Contractor directory"
        subtitle="Vetted GCs / EPCs that Bloom can invite. Bloom-Led projects require a signed MSA and Certified Installer status."
      />
      <div className="grid gap-6 xl:grid-cols-4">
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white shadow-sm xl:col-span-3">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3 font-medium">Company</th>
                <th className="px-4 py-3 font-medium">Regions</th>
                <th className="px-4 py-3 text-center font-medium">Vetted</th>
                <th className="px-4 py-3 text-center font-medium">Certified Installer</th>
                <th className="px-4 py-3 text-center font-medium">Bloom MSA</th>
                <th className="px-4 py-3 text-right font-medium">Invites / bids / wins</th>
                <th className="px-4 py-3 text-right font-medium">Awarded value</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {contractors.map((c) => (
                <tr key={c.id} className="align-top">
                  <td className="px-4 py-3">
                    <div className="font-medium text-slate-900">{c.name}</div>
                    <div className="text-xs text-slate-500">
                      {[c.contactName, c.email, c.phone].filter(Boolean).join(" · ")}
                    </div>
                    {c.notes && <div className="mt-1 max-w-md text-xs text-amber-800">{c.notes}</div>}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1">
                      {c.regions?.map((r) => (
                        <Badge key={r}>{r}</Badge>
                      ))}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-center">
                    <Toggle orgId={c.id} intent="toggleVetted" on={!!c.vetted} label="vetted" />
                  </td>
                  <td className="px-4 py-3 text-center">
                    <Toggle orgId={c.id} intent="toggleCertified" on={!!c.certifiedInstaller} label="certified installer" />
                  </td>
                  <td className="px-4 py-3 text-center">
                    <Toggle orgId={c.id} intent="toggleMsa" on={!!c.msaSigned} label="MSA" />
                    {c.msaSignedAt && <div className="mt-1 text-[11px] text-slate-500">{shortDate(c.msaSignedAt)}</div>}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    {c.invited} / {c.bids} / {c.wins}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">{c.wonValue ? money(c.wonValue) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Card title="Add contractor">
          <Form method="post" className="space-y-3" preventScrollReset>
            <input type="hidden" name="intent" value="add" />
            <div>
              <label className={labelClass} htmlFor="c-name">Company *</label>
              <input id="c-name" name="name" required className={inputClass} />
            </div>
            <div>
              <label className={labelClass} htmlFor="c-contact">Contact</label>
              <input id="c-contact" name="contactName" className={inputClass} />
            </div>
            <div>
              <label className={labelClass} htmlFor="c-email">Bid email</label>
              <input id="c-email" name="email" type="email" className={inputClass} />
            </div>
            <div>
              <label className={labelClass} htmlFor="c-regions">Regions (states)</label>
              <input id="c-regions" name="regions" placeholder="CA, NV" className={inputClass} />
            </div>
            <button type="submit" className={btn("primary", "w-full")}>
              Add (starts unvetted)
            </button>
          </Form>
        </Card>
      </div>
    </>
  );
}
