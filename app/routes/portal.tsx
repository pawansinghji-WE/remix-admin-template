import type { LoaderFunctionArgs } from "@remix-run/node";
import { Form, NavLink, Outlet, useLoaderData, useLocation } from "@remix-run/react";
import { useEffect, useState } from "react";

import { GlobalErrorBoundary } from "~/components/GlobalErrorBoundary";
import { requireUser } from "~/powerbid/auth.server";
import { PowerBidMark } from "~/powerbid/components/ui";
import { getDb, IS_EPHEMERAL } from "~/powerbid/db.server";
import type { Role } from "~/powerbid/types";
import { ROLE_LABEL } from "~/powerbid/types";

export async function loader({ request }: LoaderFunctionArgs) {
  const user = await requireUser(request);
  const db = getDb();
  const org = db.orgs.find((o) => o.id === user.orgId)!;
  const personas = db.users.map((u) => ({
    id: u.id,
    label: `${u.name} — ${ROLE_LABEL[u.role]}, ${db.orgs.find((o) => o.id === u.orgId)?.name}`,
  }));
  return { user, orgName: org.name, personas, ephemeral: IS_EPHEMERAL };
}

const NAV: { label: string; to: string; roles: Role[]; end?: boolean }[] = [
  { label: "Dashboard", to: "/portal", roles: ["admin", "owner", "contractor"], end: true },
  { label: "Projects", to: "/portal/projects", roles: ["admin", "owner"], end: true },
  { label: "My invitations", to: "/portal/projects", roles: ["contractor"], end: true },
  { label: "Submit a project", to: "/portal/projects/new", roles: ["admin", "owner"] },
  { label: "Contractors", to: "/portal/contractors", roles: ["admin"] },
  { label: "Pricing analytics", to: "/portal/analytics", roles: ["admin"] },
];

export default function PortalLayout() {
  const { user, orgName, personas, ephemeral } = useLoaderData<typeof loader>();
  const [open, setOpen] = useState(false);
  const location = useLocation();
  useEffect(() => setOpen(false), [location.pathname]);

  return (
    <div className="min-h-screen bg-slate-50">
      <aside
        className={`fixed inset-y-0 left-0 z-30 flex w-60 flex-col bg-emerald-950 text-emerald-50 transition-transform md:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex items-center gap-2.5 px-5 py-5">
          <PowerBidMark />
          <div>
            <div className="font-semibold leading-tight">PowerBid</div>
            <div className="text-xs text-emerald-300">by Bloom</div>
          </div>
        </div>
        <nav className="flex-1 space-y-0.5 px-3">
          {NAV.filter((n) => n.roles.includes(user.role)).map((n) => (
            <NavLink
              key={n.label}
              to={n.to}
              end={n.end}
              className={({ isActive }) =>
                `block rounded-md px-3 py-2 text-sm transition ${
                  isActive ? "bg-emerald-800 font-medium text-white" : "text-emerald-100 hover:bg-emerald-900"
                }`
              }
            >
              {n.label}
            </NavLink>
          ))}
        </nav>
        <div className="border-t border-emerald-900 p-4 text-xs text-emerald-300">
          <p>Private &amp; invite-only. All project, pricing and bid data stays with Bloom.</p>
          {user.role === "admin" && (
            <Form method="post" action="/portal/reset" className="mt-3">
              <button
                type="submit"
                className="cursor-pointer text-emerald-200 underline-offset-2 hover:underline"
                onClick={(e) => {
                  if (!confirm("Reset all PowerBid data to the demo data set?")) e.preventDefault();
                }}
              >
                Reset demo data
              </button>
            </Form>
          )}
        </div>
      </aside>
      {open && <button aria-label="Close menu" className="fixed inset-0 z-20 bg-black/30 md:hidden" onClick={() => setOpen(false)} />}

      <div className="md:pl-60">
        <header className="sticky top-0 z-10 flex items-center gap-3 border-b border-slate-200 bg-white/90 px-4 py-3 backdrop-blur md:px-8">
          <button
            className="rounded-md p-1.5 text-slate-700 hover:bg-slate-100 md:hidden"
            aria-label="Open menu"
            onClick={() => setOpen(true)}
          >
            <svg viewBox="0 0 20 20" className="h-5 w-5" fill="currentColor" aria-hidden="true">
              <path d="M3 5h14v2H3zM3 9h14v2H3zM3 13h14v2H3z" />
            </svg>
          </button>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-medium text-slate-900">{user.name}</div>
            <div className="truncate text-xs text-slate-500">
              {ROLE_LABEL[user.role]} · {orgName}
            </div>
          </div>
          <Form method="post" action="/?index" className="hidden items-center gap-2 lg:flex">
            <label htmlFor="persona" className="text-xs text-slate-500">
              Demo: view as
            </label>
            <select
              id="persona"
              name="userId"
              defaultValue={user.id}
              key={user.id}
              onChange={(e) => e.currentTarget.form?.requestSubmit()}
              className="max-w-72 rounded-md border border-slate-300 bg-white py-1.5 pl-2 pr-7 text-xs"
            >
              {personas.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </Form>
          <Form method="post" action="/portal/logout">
            <button type="submit" className="cursor-pointer rounded-md px-3 py-1.5 text-sm text-slate-600 hover:bg-slate-100">
              Sign out
            </button>
          </Form>
        </header>
        {ephemeral && (
          <div className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-center text-xs text-amber-900 md:px-8">
            Demo instance: changes and uploads are temporary and reset when the server restarts.
          </div>
        )}
        <main className="mx-auto max-w-7xl px-4 py-6 md:px-8 md:py-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

export function ErrorBoundary() {
  return <GlobalErrorBoundary />;
}
