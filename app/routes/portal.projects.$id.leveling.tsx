import type { ActionFunctionArgs, LoaderFunctionArgs } from "@remix-run/node";
import { Form, useLoaderData } from "@remix-run/react";
import { useState } from "react";

import { canAward, canSeeBids } from "~/powerbid/access";
import { benchmarkFor } from "~/powerbid/analytics.server";
import { Badge, btn, Card, Empty, inputClass, Notice } from "~/powerbid/components/ui";
import { logActivity, mutate } from "~/powerbid/db.server";
import { dateTime, money, perWatt } from "~/powerbid/format";
import { requireProject } from "~/powerbid/project.server";
import { orgName } from "~/powerbid/queries.server";

export async function loader({ request, params }: LoaderFunctionArgs) {
  const { user, db, project } = await requireProject(request, params.id);
  if (!canSeeBids(user)) throw new Response("Not found", { status: 404 });
  const bids = db.bids
    .filter((b) => b.projectId === project.id)
    .sort((a, b) => a.total - b.total)
    .map((b) => {
      const org = db.orgs.find((o) => o.id === b.contractorOrgId)!;
      return { ...b, orgName: org.name, msaSigned: !!org.msaSigned, certified: !!org.certifiedInstaller };
    });
  return {
    project,
    bids,
    benchmark: benchmarkFor(db, project),
    canAward: canAward(user, project),
    isAdmin: user.role === "admin",
    awardedName: project.awardedBidId ? orgName(db, bids.find((b) => b.id === project.awardedBidId)?.contractorOrgId ?? "") : null,
  };
}

export async function action({ request, params }: ActionFunctionArgs) {
  const { user, project } = await requireProject(request, params.id);
  if (!canAward(user, project)) throw new Response("You can't award this project.", { status: 403 });
  const form = await request.formData();
  const bidId = String(form.get("bidId") ?? "");
  mutate((db) => {
    const p = db.projects.find((x) => x.id === project.id)!;
    const bid = db.bids.find((b) => b.id === bidId && b.projectId === p.id);
    if (!bid) throw new Response("Choose a bid to award.", { status: 400 });
    p.status = "awarded";
    p.awardedBidId = bid.id;
    p.awardedAt = new Date().toISOString();
    p.awardedBy = user.id;
    p.awardNote = String(form.get("note") ?? "").trim();
    const onBehalf = user.role === "admin" && p.program === "supply_consult" ? " on the customer's behalf" : "";
    logActivity(db, p.id, user.id, `Awarded to ${db.orgs.find((o) => o.id === bid.contractorOrgId)?.name}${onBehalf}`);
  });
  return { ok: true };
}

function median(values: number[]) {
  const s = [...values].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

export default function Leveling() {
  const { project, bids, benchmark, canAward, isAdmin, awardedName } = useLoaderData<typeof loader>();
  const [selected, setSelected] = useState<string>(project.awardedBidId ?? bids[0]?.id ?? "");
  const [showPct, setShowPct] = useState(false);

  if (bids.length === 0) return <Empty>No bids received yet.</Empty>;

  const low = bids[0].total;
  const benchTotal = Object.values(benchmark.byItem).reduce((s, v) => s + v, 0);

  return (
    <div className="space-y-6">
      {project.status === "bidding" && (
        <Notice tone="warn">Bidding is still open: this is a live preview and bids may still be revised.</Notice>
      )}
      {project.status === "awarded" && awardedName && <Notice tone="success">Awarded to {awardedName}.</Notice>}

      <Card
        title="Line-item leveling"
        bodyClass=""
        actions={
          <label className="flex items-center gap-2 text-xs text-slate-600">
            <input type="checkbox" checked={showPct} onChange={(e) => setShowPct(e.target.checked)} /> Show variance vs. median
          </label>
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500">
              <tr>
                <th className="sticky left-0 bg-slate-50 px-4 py-3 text-left font-medium uppercase tracking-wider">Line item</th>
                {bids.map((b, i) => (
                  <th key={b.id} className={`min-w-40 px-4 py-3 text-right align-bottom ${b.id === project.awardedBidId ? "bg-emerald-50" : ""}`}>
                    <div className="text-[11px] uppercase tracking-wider text-slate-400">#{i + 1}</div>
                    <div className="text-sm font-semibold normal-case text-slate-900">{b.orgName}</div>
                    <div className="mt-1 flex justify-end gap-1">
                      {b.certified && <Badge>Certified</Badge>}
                      {!b.msaSigned && <Badge className="bg-amber-50 text-amber-800 ring-amber-200">No MSA</Badge>}
                    </div>
                  </th>
                ))}
                <th className="min-w-36 px-4 py-3 text-right align-bottom font-medium">
                  <div className="text-[11px] uppercase tracking-wider text-slate-400">Benchmark</div>
                  <div className="font-normal normal-case text-slate-600">{benchmark.scope}</div>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {project.sovItems.map((item) => {
                const vals = bids.map((b) => b.lines.find((l) => l.sovItemId === item.id)?.amount ?? 0);
                const min = Math.min(...vals);
                const max = Math.max(...vals);
                const med = median(vals);
                const bench = benchmark.byItem[item.id];
                return (
                  <tr key={item.id}>
                    <td className="sticky left-0 bg-white px-4 py-2 text-slate-800">
                      <span className="mr-2 tabular-nums text-slate-400">{item.code}</span>
                      {item.description}
                    </td>
                    {bids.map((b, i) => {
                      const v = vals[i];
                      const note = b.lines.find((l) => l.sovItemId === item.id)?.note;
                      const tone =
                        bids.length > 1 && v === min ? "text-emerald-700 font-medium" : bids.length > 1 && v === max ? "text-rose-700" : "text-slate-800";
                      return (
                        <td key={b.id} className={`px-4 py-2 text-right tabular-nums ${tone} ${b.id === project.awardedBidId ? "bg-emerald-50/60" : ""}`} title={note}>
                          {v === 0 ? <span className="text-amber-700">Not priced</span> : money(v)}
                          {showPct && med > 0 && v > 0 && (
                            <div className="text-[11px] text-slate-500">
                              {v >= med ? "+" : ""}
                              {(((v - med) / med) * 100).toFixed(0)}%
                            </div>
                          )}
                          {note && <span className="ml-1 text-amber-600">*</span>}
                        </td>
                      );
                    })}
                    <td className="px-4 py-2 text-right tabular-nums text-slate-500">{bench ? money(bench) : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot className="border-t-2 border-slate-200 bg-slate-50">
              <tr className="font-semibold text-slate-900">
                <td className="sticky left-0 bg-slate-50 px-4 py-3">Total base bid</td>
                {bids.map((b) => (
                  <td key={b.id} className="px-4 py-3 text-right tabular-nums">
                    {money(b.total)}
                    <div className="text-xs font-normal text-slate-500">
                      {perWatt(b.total, project.capacityKw)}
                      {b.total > low && ` · +${(((b.total - low) / low) * 100).toFixed(1)}%`}
                    </div>
                  </td>
                ))}
                <td className="px-4 py-3 text-right tabular-nums text-slate-500">
                  {benchTotal ? (
                    <>
                      {money(benchTotal)}
                      <div className="text-xs font-normal">{perWatt(benchTotal, project.capacityKw)}</div>
                    </>
                  ) : (
                    "—"
                  )}
                </td>
              </tr>
              <Row label="Schedule" values={bids.map((b) => `${b.scheduleWeeks} weeks`)} />
              <Row label="Valid for" values={bids.map((b) => `${b.validDays} days`)} />
              <Row label="Submitted" values={bids.map((b) => `Rev ${b.revision} · ${dateTime(b.submittedAt)}`)} />
            </tfoot>
          </table>
        </div>
        <p className="border-t border-slate-100 px-4 py-2 text-xs text-slate-500">
          Green = lowest on the line, red = highest. <span className="text-amber-600">*</span> = bidder note (hover to read). Benchmark is the average awarded $/kW for each line, scaled to this project.
        </p>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        {bids.map((b) => (
          <Card key={b.id} title={`${b.orgName} — scope notes`}>
            <div className="space-y-3 text-sm">
              <div>
                <div className="text-xs font-medium uppercase tracking-wider text-slate-500">Exclusions</div>
                <p className="whitespace-pre-line text-slate-800">{b.exclusions || "None stated"}</p>
              </div>
              <div>
                <div className="text-xs font-medium uppercase tracking-wider text-slate-500">Clarifications</div>
                <p className="whitespace-pre-line text-slate-800">{b.clarifications || "None stated"}</p>
              </div>
              {b.lines.some((l) => l.note) && (
                <div>
                  <div className="text-xs font-medium uppercase tracking-wider text-slate-500">Line notes</div>
                  <ul className="list-disc pl-5 text-slate-800">
                    {b.lines
                      .filter((l) => l.note)
                      .map((l) => (
                        <li key={l.sovItemId}>
                          {project.sovItems.find((s) => s.id === l.sovItemId)?.description}: {l.note}
                        </li>
                      ))}
                  </ul>
                </div>
              )}
            </div>
          </Card>
        ))}
      </div>

      {canAward && (
        <Card title={project.program === "supply_consult" && isAdmin ? "Award (record the customer's choice)" : "Award"}>
          <Form method="post" className="space-y-4">
            <div className="flex flex-wrap gap-2">
              {bids.map((b) => (
                <label
                  key={b.id}
                  className={`flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm ${
                    selected === b.id ? "border-emerald-500 bg-emerald-50" : "border-slate-300"
                  }`}
                >
                  <input type="radio" name="bidId" value={b.id} checked={selected === b.id} onChange={() => setSelected(b.id)} />
                  {b.orgName} · {money(b.total)}
                  {!b.msaSigned && <Badge className="bg-amber-50 text-amber-800 ring-amber-200">Outside Bloom MSA</Badge>}
                </label>
              ))}
            </div>
            <textarea name="note" rows={2} className={inputClass} placeholder="Award rationale (kept in the project record)" aria-label="Award note" />
            <button
              type="submit"
              className={btn("primary")}
              onClick={(e) => {
                if (!confirm("Award this project? Other bidders will see that bidding has closed.")) e.preventDefault();
              }}
            >
              Award project
            </button>
          </Form>
        </Card>
      )}
      {!canAward && project.status !== "awarded" && project.program === "bloom_led" && !isAdmin && (
        <Notice>This is a Bloom-Led Install project: Bloom will award after leveling.</Notice>
      )}
    </div>
  );
}

function Row({ label, values }: { label: string; values: string[] }) {
  return (
    <tr className="text-xs text-slate-600">
      <td className="sticky left-0 bg-slate-50 px-4 py-1.5">{label}</td>
      {values.map((v, i) => (
        <td key={i} className="px-4 py-1.5 text-right">
          {v}
        </td>
      ))}
      <td />
    </tr>
  );
}
