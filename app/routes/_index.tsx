import type { ActionFunctionArgs, LoaderFunctionArgs, MetaFunction } from "@remix-run/node";
import { Form, Link, useLoaderData } from "@remix-run/react";

import { getUser, signIn } from "~/powerbid/auth.server";
import { PowerBidMark } from "~/powerbid/components/ui";
import { getDb } from "~/powerbid/db.server";
import { ROLE_LABEL } from "~/powerbid/types";

export const meta: MetaFunction = () => [
  { title: "Bloom PowerBid · Project Bidding Portal" },
  { name: "description", content: "Private, Bloom-owned bidding portal for owners, GCs and EPCs." },
];

export async function loader({ request }: LoaderFunctionArgs) {
  const db = getDb();
  const current = await getUser(request);
  const personas = db.users.map((u) => ({
    ...u,
    orgName: db.orgs.find((o) => o.id === u.orgId)?.name ?? "",
  }));
  return { personas, currentId: current?.id ?? null };
}

export async function action({ request }: ActionFunctionArgs) {
  const form = await request.formData();
  const userId = String(form.get("userId") ?? "");
  if (!getDb().users.some((u) => u.id === userId)) {
    throw new Response("Unknown user", { status: 400 });
  }
  return signIn(request, userId);
}

const STEPS = [
  ["Submit", "Owner submits a project with site details and documents."],
  ["Invite", "Bloom sends a private RFP to vetted GCs / EPCs under NDA."],
  ["Bid", "Bidders price a common schedule of values (SOV)."],
  ["Level", "Side-by-side scope and price leveling, line by line."],
  ["Award", "Bloom, or the customer for Supply & Consult, awards the job."],
  ["Learn", "Every bid feeds cross-project pricing by AHJ."],
];

export default function Landing() {
  const { personas, currentId } = useLoaderData<typeof loader>();
  const groups = (["admin", "owner", "contractor"] as const).map((role) => ({
    role,
    users: personas.filter((p) => p.role === role),
  }));

  return (
    <div className="min-h-screen bg-gradient-to-b from-emerald-950 via-emerald-900 to-slate-100 to-[55%]">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-6">
        <div className="flex items-center gap-3 text-white">
          <PowerBidMark />
          <span className="text-lg font-semibold">Bloom PowerBid</span>
        </div>
        {currentId && (
          <Link to="/portal" className="rounded-md bg-white/10 px-4 py-2 text-sm font-medium text-white ring-1 ring-white/30 hover:bg-white/20">
            Continue to portal →
          </Link>
        )}
      </header>

      <section className="mx-auto max-w-6xl px-6 pb-10 pt-6 text-white">
        <p className="text-sm font-medium uppercase tracking-wider text-emerald-300">Project Bidding Portal · MVP</p>
        <h1 className="mt-3 max-w-3xl text-4xl font-semibold leading-tight md:text-5xl">
          One private place to bid, level and award Bloom projects.
        </h1>
        <p className="mt-4 max-w-2xl text-emerald-100">
          Owners submit a project, Bloom sends the RFP to vetted GCs and EPCs, and bids, scope comparison and award are
          managed together. All project, pricing and bid-history data stays with Bloom.
        </p>
        <ol className="mt-8 grid grid-cols-2 gap-3 md:grid-cols-6">
          {STEPS.map(([title, text], i) => (
            <li key={title} className="rounded-lg bg-white/10 p-3 ring-1 ring-white/15">
              <div className="text-xs text-emerald-300">Step {i + 1}</div>
              <div className="font-semibold">{title}</div>
              <div className="mt-1 text-xs text-emerald-100/90">{text}</div>
            </li>
          ))}
        </ol>
      </section>

      <section className="mx-auto max-w-6xl px-6 pb-16">
        <div className="rounded-xl bg-white p-6 shadow-lg ring-1 ring-slate-200">
          <h2 className="text-lg font-semibold text-slate-900">Sign in as a demo user</h2>
          <p className="mt-1 text-sm text-slate-600">
            Each role sees a different portal. Switch at any time from the top bar to walk through the full flow.
          </p>
          <div className="mt-6 grid gap-6 md:grid-cols-3">
            {groups.map(({ role, users }) => (
              <div key={role}>
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">{ROLE_LABEL[role]}</h3>
                <ul className="space-y-2">
                  {users.map((u) => (
                    <li key={u.id}>
                      <Form method="post">
                        <input type="hidden" name="userId" value={u.id} />
                        <button
                          type="submit"
                          className={`w-full cursor-pointer rounded-lg border p-3 text-left transition hover:border-emerald-400 hover:bg-emerald-50 ${
                            u.id === currentId ? "border-emerald-500 bg-emerald-50" : "border-slate-200"
                          }`}
                        >
                          <div className="text-sm font-medium text-slate-900">{u.name}</div>
                          <div className="text-xs text-slate-500">
                            {u.title} · {u.orgName}
                          </div>
                        </button>
                      </Form>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
