import type { LoaderFunctionArgs, MetaFunction } from "@remix-run/node";
import { NavLink, Outlet, useLoaderData } from "@remix-run/react";

import { GlobalErrorBoundary } from "~/components/GlobalErrorBoundary";
import { canSeeBids, hasNdaAccess, inviteFor } from "~/powerbid/access";
import { PageHeader, ProgramBadge, StatusBadge } from "~/powerbid/components/ui";
import { capacity, shortDate } from "~/powerbid/format";
import { requireProject } from "~/powerbid/project.server";
import { orgName } from "~/powerbid/queries.server";
import type { ProjectStatus } from "~/powerbid/types";

export const meta: MetaFunction<typeof loader> = ({ data }) => [{ title: `${data?.project.name ?? "Project"} · PowerBid` }];

export async function loader({ request, params }: LoaderFunctionArgs) {
  const { user, db, project } = await requireProject(request, params.id);
  return {
    project: { id: project.id, name: project.name, code: project.code, status: project.status, program: project.program, ahj: project.ahj, capacityKw: project.capacityKw, bidDueDate: project.bidDueDate },
    ownerName: orgName(db, project.ownerOrgId),
    role: user.role,
    showBids: canSeeBids(user),
    ndaOk: hasNdaAccess(db, user, project),
    inviteStatus: inviteFor(db, user, project.id)?.status ?? null,
    bidCount: db.bids.filter((b) => b.projectId === project.id).length,
    inviteCount: db.invites.filter((i) => i.projectId === project.id).length,
  };
}

const STAGES: ProjectStatus[] = ["submitted", "bidding", "leveling", "awarded"];
const STAGE_NAMES = ["Submitted", "Out to bid", "Leveling", "Awarded"];

export default function ProjectLayout() {
  const { project, ownerName, role, showBids, ndaOk, inviteStatus, bidCount, inviteCount } = useLoaderData<typeof loader>();
  const base = `/portal/projects/${project.id}`;
  const stageIndex = STAGES.indexOf(project.status);

  const tabs: { label: string; to: string; end?: boolean }[] = [{ label: "Overview", to: base, end: true }];
  if (role === "contractor") {
    tabs.push({ label: ndaOk ? "Documents" : "Documents 🔒", to: `${base}/documents` });
    tabs.push({ label: inviteStatus === "submitted" ? "My bid ✓" : "Submit bid", to: `${base}/bid` });
  } else {
    tabs.push({ label: "Documents", to: `${base}/documents` });
    tabs.push({ label: `Bidders (${inviteCount})`, to: `${base}/bidders` });
    if (showBids) tabs.push({ label: `Bid leveling (${bidCount})`, to: `${base}/leveling` });
    tabs.push({ label: "Activity", to: `${base}/activity` });
  }

  return (
    <>
      <PageHeader
        eyebrow={
          <span>
            {project.code} · {ownerName}
          </span>
        }
        title={project.name}
        subtitle={
          <span className="flex flex-wrap items-center gap-2">
            <StatusBadge status={project.status} />
            <ProgramBadge program={project.program} />
            <span>
              {project.ahj} · {capacity(project.capacityKw)} · Bids due {shortDate(project.bidDueDate)}
            </span>
          </span>
        }
      />

      <ol className="mb-6 grid grid-cols-4 gap-1" aria-label="Project stage">
        {STAGE_NAMES.map((name, i) => (
          <li key={name}>
            <div className={`h-1.5 rounded-full ${i <= stageIndex ? "bg-emerald-500" : "bg-slate-200"}`} />
            <div className={`mt-1.5 text-xs ${i === stageIndex ? "font-semibold text-emerald-800" : "text-slate-500"}`}>{name}</div>
          </li>
        ))}
      </ol>

      <nav className="mb-6 flex gap-1 overflow-x-auto border-b border-slate-200">
        {tabs.map((t) => (
          <NavLink
            key={t.to}
            to={t.to}
            end={t.end}
            preventScrollReset
            className={({ isActive }) =>
              `-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-sm transition ${
                isActive ? "border-emerald-600 font-medium text-emerald-800" : "border-transparent text-slate-600 hover:text-slate-900"
              }`
            }
          >
            {t.label}
          </NavLink>
        ))}
      </nav>
      <Outlet />
    </>
  );
}

export function ErrorBoundary() {
  return <GlobalErrorBoundary />;
}
