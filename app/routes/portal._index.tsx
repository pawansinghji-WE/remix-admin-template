import type { LoaderFunctionArgs, MetaFunction } from "@remix-run/node";
import { Link, useLoaderData } from "@remix-run/react";

import { requireUser } from "~/powerbid/auth.server";
import { Card, Empty, LinkButton, PageHeader, ProgramBadge, Stat, StatusBadge } from "~/powerbid/components/ui";
import { getDb } from "~/powerbid/db.server";
import { capacity, dateTime, money, perWatt, shortDate } from "~/powerbid/format";
import { projectSummaries, userName } from "~/powerbid/queries.server";

export const meta: MetaFunction = () => [{ title: "Dashboard · PowerBid" }];

export async function loader({ request }: LoaderFunctionArgs) {
  const user = await requireUser(request);
  const db = getDb();
  const projects = projectSummaries(db, user);
  const ids = new Set(projects.map((p) => p.id));
  const activity = db.activity
    .filter((a) => ids.has(a.projectId))
    // Contractors only see their own events: Bloom's entries can name other bidders.
    .filter((a) => user.role !== "contractor" || a.userId === user.id)
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 8)
    .map((a) => ({
      ...a,
      who: userName(db, a.userId),
      project: projects.find((p) => p.id === a.projectId)!.name,
    }));

  const awarded = projects.filter((p) => p.status === "awarded" && p.awardedTotal !== null);
  const awardedValue = awarded.reduce((s, p) => s + (p.awardedTotal ?? 0), 0);
  const awardedKw = awarded.reduce((s, p) => s + p.capacityKw, 0);
  return {
    user,
    projects,
    activity,
    stats: {
      review: projects.filter((p) => p.status === "submitted").length,
      bidding: projects.filter((p) => p.status === "bidding").length,
      leveling: projects.filter((p) => p.status === "leveling").length,
      awarded: awarded.length,
      awardedValue,
      awardedPerW: awardedKw ? awardedValue / (awardedKw * 1000) : 0,
      bidsCaptured: db.bids.filter((b) => ids.has(b.projectId)).length,
      pendingNda: projects.filter((p) => p.myInviteStatus === "invited" && !p.myNdaAccepted).length,
      toBid: projects.filter((p) => p.myInviteStatus === "invited" && p.status === "bidding").length,
      submitted: projects.filter((p) => p.myInviteStatus === "submitted").length,
    },
  };
}

export default function PortalHome() {
  const { user, projects, activity, stats } = useLoaderData<typeof loader>();
  const active = projects.filter((p) => p.status !== "awarded");

  return (
    <>
      <PageHeader
        eyebrow="Dashboard"
        title={`Welcome back, ${user.name.split(" ")[0]}`}
        subtitle={
          user.role === "admin"
            ? "Bloom preconstruction overview across all projects."
            : user.role === "owner"
              ? "Your projects submitted to Bloom."
              : "Projects you have been invited to bid on."
        }
        actions={user.role !== "contractor" && <LinkButton to="/portal/projects/new">Submit a project</LinkButton>}
      />

      {user.role === "contractor" ? (
        <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
          <Stat label="Open invitations" value={stats.toBid} hint="Awaiting your bid" />
          <Stat label="NDA pending" value={stats.pendingNda} hint="Accept to unlock documents" />
          <Stat label="Bids submitted" value={stats.submitted} />
          <Stat label="Invitations total" value={projects.length} />
        </div>
      ) : (
        <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
          <Stat label="Awaiting Bloom review" value={stats.review} />
          <Stat label="Out to bid / leveling" value={`${stats.bidding} / ${stats.leveling}`} />
          <Stat label="Awarded value" value={money(stats.awardedValue)} hint={`${stats.awarded} projects · avg $${stats.awardedPerW.toFixed(2)}/W`} />
          <Stat label="Bids captured" value={stats.bidsCaptured} hint="Including non-winning bids" />
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <Card title={user.role === "contractor" ? "Your active invitations" : "Active projects"} className="lg:col-span-2" bodyClass="">
          {active.length === 0 ? (
            <div className="p-5">
              <Empty>No active projects.</Empty>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {active.map((p) => (
                <li key={p.id}>
                  <Link to={`/portal/projects/${p.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3 hover:bg-slate-50">
                    <div className="min-w-0 basis-full sm:basis-0 sm:flex-1">
                      <div className="truncate text-sm font-medium text-slate-900">{p.name}</div>
                      <div className="text-xs text-slate-500">
                        {p.code} · {p.ahj} · {capacity(p.capacityKw)} · Bids due {shortDate(p.bidDueDate)}
                      </div>
                    </div>
                    <ProgramBadge program={p.program} />
                    {user.role === "contractor" ? (
                      <span className="text-xs text-slate-600">
                        {p.myInviteStatus === "submitted" ? "Bid submitted" : p.myNdaAccepted ? "Ready to bid" : "NDA required"}
                      </span>
                    ) : (
                      <span className="text-xs tabular-nums text-slate-600">
                        {p.bidCount}/{p.invitedCount} bids
                        {p.lowBid !== null && ` · low ${perWatt(p.lowBid, p.capacityKw)}`}
                      </span>
                    )}
                    <StatusBadge status={p.status} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Recent activity" bodyClass="">
          {activity.length === 0 ? (
            <div className="p-5 text-sm text-slate-500">Nothing yet.</div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {activity.map((a) => (
                <li key={a.id} className="px-5 py-3 text-sm">
                  <div className="text-slate-900">{a.message}</div>
                  <div className="text-xs text-slate-500">
                    {a.project} · {a.who} · {dateTime(a.at)}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
