import type { LoaderFunctionArgs, MetaFunction } from "@remix-run/node";
import { Link, useLoaderData, useSearchParams } from "@remix-run/react";

import { requireUser } from "~/powerbid/auth.server";
import { Empty, LinkButton, PageHeader, ProgramBadge, StatusBadge } from "~/powerbid/components/ui";
import { getDb } from "~/powerbid/db.server";
import { capacity, money, perWatt, shortDate } from "~/powerbid/format";
import { projectSummaries } from "~/powerbid/queries.server";
import type { ProjectStatus } from "~/powerbid/types";
import { STATUS_LABEL } from "~/powerbid/types";

export const meta: MetaFunction = () => [{ title: "Projects · PowerBid" }];

export async function loader({ request }: LoaderFunctionArgs) {
  const user = await requireUser(request);
  return { user, projects: projectSummaries(getDb(), user) };
}

const FILTERS: ("all" | ProjectStatus)[] = ["all", "submitted", "bidding", "leveling", "awarded"];

export default function Projects() {
  const { user, projects } = useLoaderData<typeof loader>();
  const [params, setParams] = useSearchParams();
  const status = (params.get("status") ?? "all") as (typeof FILTERS)[number];
  const q = (params.get("q") ?? "").toLowerCase();
  const rows = projects.filter(
    (p) =>
      (status === "all" || p.status === status) &&
      (!q || `${p.name} ${p.code} ${p.ahj} ${p.ownerName}`.toLowerCase().includes(q))
  );
  const isContractor = user.role === "contractor";

  return (
    <>
      <PageHeader
        title={isContractor ? "My invitations" : "Projects"}
        subtitle={isContractor ? "Private RFPs Bloom has invited your company to." : `${projects.length} projects`}
        actions={!isContractor && <LinkButton to="/portal/projects/new">Submit a project</LinkButton>}
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        {FILTERS.map((f) => (
          <button
            key={f}
            onClick={() => {
              const next = new URLSearchParams(params);
              if (f === "all") next.delete("status");
              else next.set("status", f);
              setParams(next, { replace: true });
            }}
            className={`cursor-pointer rounded-full px-3 py-1 text-xs font-medium ring-1 ring-inset ${
              status === f ? "bg-emerald-600 text-white ring-emerald-600" : "bg-white text-slate-700 ring-slate-300 hover:bg-slate-50"
            }`}
          >
            {f === "all" ? "All" : STATUS_LABEL[f]} ({f === "all" ? projects.length : projects.filter((p) => p.status === f).length})
          </button>
        ))}
        <input
          type="search"
          placeholder="Search name, code, AHJ, owner…"
          defaultValue={params.get("q") ?? ""}
          onChange={(e) => {
            const next = new URLSearchParams(params);
            if (e.target.value) next.set("q", e.target.value);
            else next.delete("q");
            setParams(next, { replace: true });
          }}
          className="ml-auto w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm sm:w-72"
        />
      </div>

      {rows.length === 0 ? (
        <Empty>No projects match.</Empty>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white shadow-sm">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3 font-medium">Project</th>
                {!isContractor && <th className="px-4 py-3 font-medium">Owner</th>}
                <th className="px-4 py-3 font-medium">AHJ</th>
                <th className="px-4 py-3 text-right font-medium">Size</th>
                <th className="px-4 py-3 font-medium">Bids due</th>
                <th className="px-4 py-3 font-medium">{isContractor ? "Your status" : "Bids"}</th>
                {!isContractor && <th className="px-4 py-3 text-right font-medium">Low / awarded</th>}
                <th className="px-4 py-3 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <Link to={`/portal/projects/${p.id}`} className="font-medium text-slate-900 hover:text-emerald-700">
                      {p.name}
                    </Link>
                    <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-500">
                      {p.code} <ProgramBadge program={p.program} />
                    </div>
                  </td>
                  {!isContractor && <td className="px-4 py-3 text-slate-700">{p.ownerName}</td>}
                  <td className="px-4 py-3 text-slate-700">{p.ahj}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{capacity(p.capacityKw)}</td>
                  <td className="whitespace-nowrap px-4 py-3">{shortDate(p.bidDueDate)}</td>
                  <td className="px-4 py-3 tabular-nums">
                    {isContractor
                      ? p.myInviteStatus === "submitted"
                        ? "Bid submitted"
                        : p.myInviteStatus === "declined"
                          ? "Declined"
                          : p.myNdaAccepted
                            ? "Ready to bid"
                            : "NDA required"
                      : `${p.bidCount} / ${p.invitedCount}`}
                  </td>
                  {!isContractor && (
                    <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums">
                      {p.awardedTotal !== null ? (
                        <>
                          {money(p.awardedTotal)} <span className="text-xs text-slate-500">{perWatt(p.awardedTotal, p.capacityKw)}</span>
                        </>
                      ) : p.lowBid !== null ? (
                        <>
                          {money(p.lowBid)} <span className="text-xs text-slate-500">{perWatt(p.lowBid, p.capacityKw)}</span>
                        </>
                      ) : (
                        "—"
                      )}
                    </td>
                  )}
                  <td className="px-4 py-3">
                    <StatusBadge status={p.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
