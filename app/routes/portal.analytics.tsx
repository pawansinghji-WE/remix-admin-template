import type { LoaderFunctionArgs, MetaFunction } from "@remix-run/node";
import { useLoaderData, useSearchParams } from "@remix-run/react";

import { ahjSummary, lineStats } from "~/powerbid/analytics.server";
import { requireUser } from "~/powerbid/auth.server";
import { Card, LinkButton, PageHeader, Stat } from "~/powerbid/components/ui";
import { getDb } from "~/powerbid/db.server";
import { DEFAULT_SOV } from "~/powerbid/seed";

export const meta: MetaFunction = () => [{ title: "Pricing analytics · PowerBid" }];

export async function loader({ request }: LoaderFunctionArgs) {
  await requireUser(request, ["admin"]);
  const db = getDb();
  const ahjs = ahjSummary(db);
  const awarded = db.projects.filter((p) => p.awardedBidId);
  const portfolioAwarded = lineStats(db, awarded, true);
  const portfolioAll = lineStats(db, db.projects, false);
  const nonWinning = db.bids.filter((b) => !db.projects.some((p) => p.awardedBidId === b.id)).length;
  return {
    ahjs,
    portfolioAwarded,
    portfolioAll,
    totals: { bids: db.bids.length, nonWinning, projects: db.projects.length, awarded: awarded.length },
  };
}

export default function Analytics() {
  const { ahjs, portfolioAwarded, portfolioAll, totals } = useLoaderData<typeof loader>();
  const [params, setParams] = useSearchParams();
  const basis = params.get("basis") === "all" ? "all" : "awarded";

  // Line items in SOV order, union of all items seen.
  const order = DEFAULT_SOV.map((s) => s.id);
  const items = [...new Map([...portfolioAll].map((l) => [l.sovItemId, l.description])).entries()].sort(
    (a, b) => (order.indexOf(a[0]) + 1 || 99) - (order.indexOf(b[0]) + 1 || 99)
  );
  const portfolio = basis === "all" ? portfolioAll : portfolioAwarded;
  const portfolioFor = (id: string) => portfolio.find((l) => l.sovItemId === id)?.perKw;
  const withData = ahjs.filter((a) => a.bids > 0);
  const maxPerW = Math.max(...withData.map((a) => a.spread?.max ?? 0), 0.01);

  return (
    <>
      <PageHeader
        title="Pricing analytics"
        subtitle="Cross-project SOV pricing by AHJ, normalized to $/kW. Every bid is captured, including non-winning bids."
        actions={
          <>
            <LinkButton to="/portal/export/bids.csv" variant="secondary" reloadDocument>
              Export all bids (CSV)
            </LinkButton>
            <LinkButton to="/portal/export/projects.csv" variant="secondary" reloadDocument>
              Export projects (CSV)
            </LinkButton>
          </>
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Bids captured" value={totals.bids} />
        <Stat label="Non-winning bids kept" value={totals.nonWinning} hint="Pricing a hosted platform would not return" />
        <Stat label="Projects" value={totals.projects} hint={`${totals.awarded} awarded`} />
        <Stat label="AHJs with pricing" value={withData.length} />
      </div>

      <Card title="Installed cost by AHJ ($/W)" className="mb-6">
        <ul className="space-y-3">
          {withData.map((a) => (
            <li key={a.ahj} className="grid grid-cols-1 items-center gap-2 text-sm md:grid-cols-[16rem_1fr_9rem]">
              <div>
                <div className="font-medium text-slate-900">{a.ahj}</div>
                <div className="text-xs text-slate-500">
                  {a.projects} {a.projects === 1 ? "project" : "projects"} · {a.bids} bids
                </div>
              </div>
              <div className="relative h-6 rounded bg-slate-100" aria-hidden="true">
                {a.spread && (
                  <div
                    className="absolute top-1.5 h-3 rounded bg-emerald-200"
                    style={{ left: `${(a.spread.min / maxPerW) * 100}%`, width: `${Math.max(((a.spread.max - a.spread.min) / maxPerW) * 100, 0.5)}%` }}
                  />
                )}
                {a.awardedPerW !== null && (
                  <div className="absolute top-0 h-6 w-1 rounded bg-emerald-700" style={{ left: `${(a.awardedPerW / maxPerW) * 100}%` }} />
                )}
              </div>
              <div className="text-right tabular-nums text-slate-700">
                {a.awardedPerW !== null ? <strong>${a.awardedPerW.toFixed(2)}/W</strong> : <span className="text-slate-400">no award yet</span>}
                {a.spread && (
                  <div className="text-xs text-slate-500">
                    range ${a.spread.min.toFixed(2)}–${a.spread.max.toFixed(2)}
                  </div>
                )}
              </div>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-xs text-slate-500">
          Light bar: range of all bids received. Dark marker: average awarded price.
        </p>
      </Card>

      <Card
        title="SOV unit cost by AHJ ($/kW)"
        bodyClass=""
        actions={
          <div className="flex rounded-md ring-1 ring-slate-300">
            {(["awarded", "all"] as const).map((b) => (
              <button
                key={b}
                onClick={() => {
                  const next = new URLSearchParams(params);
                  next.set("basis", b);
                  setParams(next, { replace: true, preventScrollReset: true });
                }}
                className={`cursor-pointer px-3 py-1 text-xs ${basis === b ? "bg-emerald-600 text-white" : "text-slate-600"}`}
              >
                {b === "awarded" ? "Portfolio: awarded" : "Portfolio: all bids"}
              </button>
            ))}
          </div>
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500">
              <tr>
                <th className="sticky left-0 bg-slate-50 px-4 py-3 text-left font-medium uppercase tracking-wider">SOV line</th>
                <th className="px-4 py-3 text-right font-medium">Portfolio</th>
                {withData.map((a) => (
                  <th key={a.ahj} className="min-w-32 px-4 py-3 text-right font-medium">
                    {a.ahj}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map(([id, description]) => {
                const base = portfolioFor(id);
                return (
                  <tr key={id}>
                    <td className="sticky left-0 bg-white px-4 py-2 text-slate-800">{description}</td>
                    <td className="px-4 py-2 text-right font-medium tabular-nums">{base ? `$${base.toFixed(0)}` : "—"}</td>
                    {withData.map((a) => {
                      const v = a.lines.find((l) => l.sovItemId === id)?.perKw;
                      const diff = v && base ? (v - base) / base : 0;
                      return (
                        <td
                          key={a.ahj}
                          className={`px-4 py-2 text-right tabular-nums ${diff > 0.08 ? "text-rose-700" : diff < -0.08 ? "text-emerald-700" : "text-slate-700"}`}
                        >
                          {v ? `$${v.toFixed(0)}` : "—"}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="border-t border-slate-100 px-4 py-2 text-xs text-slate-500">
          AHJ columns average all bids received in that jurisdiction. Red / green = more than 8% above / below the portfolio figure.
        </p>
      </Card>
    </>
  );
}
