import type { LoaderFunctionArgs } from "@remix-run/node";
import { useLoaderData } from "@remix-run/react";

import { Card, Empty } from "~/powerbid/components/ui";
import { dateTime } from "~/powerbid/format";
import { requireProject } from "~/powerbid/project.server";
import { orgName } from "~/powerbid/queries.server";

export async function loader({ request, params }: LoaderFunctionArgs) {
  const { user, db, project } = await requireProject(request, params.id);
  if (user.role === "contractor") throw new Response("Not found", { status: 404 });
  const entries = db.activity
    .filter((a) => a.projectId === project.id)
    .sort((a, b) => b.at.localeCompare(a.at))
    .map((a) => {
      const u = db.users.find((x) => x.id === a.userId);
      return { ...a, who: u ? `${u.name} (${orgName(db, u.orgId)})` : "System" };
    });
  return { entries };
}

export default function ActivityLog() {
  const { entries } = useLoaderData<typeof loader>();
  if (!entries.length) return <Empty>No activity yet.</Empty>;
  return (
    <Card title="Audit trail" bodyClass="">
      <ol className="divide-y divide-slate-100">
        {entries.map((a) => (
          <li key={a.id} className="flex flex-wrap justify-between gap-2 px-5 py-3 text-sm">
            <div>
              <div className="text-slate-900">{a.message}</div>
              <div className="text-xs text-slate-500">{a.who}</div>
            </div>
            <time className="text-xs tabular-nums text-slate-500">{dateTime(a.at)}</time>
          </li>
        ))}
      </ol>
    </Card>
  );
}
